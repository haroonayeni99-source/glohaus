-- Additive only. Do not activate legal acceptance until final terms and business details are approved.
-- No historical acceptance is inferred or backfilled. No new public schema/API grants.
CREATE TABLE beauty.legal_acceptances (
  user_id uuid NOT NULL REFERENCES beauty.users(id),
  document text NOT NULL CHECK(document IN ('terms','professional-terms','data-processing')),
  version text NOT NULL CHECK(version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  adult_confirmed boolean NOT NULL DEFAULT false,
  PRIMARY KEY(user_id,document,version)
);
ALTER TABLE beauty.legal_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.legal_acceptances FORCE ROW LEVEL SECURITY;
CREATE POLICY legal_acceptance_self_read ON beauty.legal_acceptances FOR SELECT TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=user_id AND u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL));
CREATE POLICY legal_acceptance_self_insert ON beauty.legal_acceptances FOR INSERT TO beauty_app
 WITH CHECK(EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=user_id AND u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now()))
 AND (document='terms' OR EXISTS(SELECT 1 FROM beauty.user_roles r WHERE r.user_id=legal_acceptances.user_id AND r.role='professional'))
 AND (document<>'professional-terms' OR adult_confirmed));
REVOKE ALL ON beauty.legal_acceptances FROM PUBLIC,anon,authenticated;
GRANT SELECT ON beauty.legal_acceptances TO beauty_app;
GRANT INSERT(user_id,document,version,adult_confirmed) ON beauty.legal_acceptances TO beauty_app;
-- UPDATE/DELETE and accepted_at overrides are deliberately not granted.
