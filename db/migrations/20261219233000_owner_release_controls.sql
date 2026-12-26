-- Additive preparation only: settings have no effect until each enforcement path is integrated.
CREATE TABLE beauty.feature_release_settings (
 feature text PRIMARY KEY CHECK(feature ~ '^[a-z][a-z0-9-]{1,79}$'),
 mode text NOT NULL CHECK(mode IN('public','coming_soon','hidden','owner_only','invite_only','paused')),
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE beauty.feature_release_invitations (
 feature text NOT NULL REFERENCES beauty.feature_release_settings(feature),
 user_id uuid NOT NULL REFERENCES beauty.users(id),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 PRIMARY KEY(feature,user_id)
);
CREATE TABLE beauty.feature_release_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_auth_id text NOT NULL,
 feature text NOT NULL,
 action text NOT NULL,
 previous jsonb,
 current_value jsonb NOT NULL,
 reason text NOT NULL CHECK(length(reason) BETWEEN 3 AND 500),
 recorded_at timestamptz NOT NULL DEFAULT now()
);
-- Only catalogue entries supplied by migrations may be configured. A public
-- mode never overrides ordinary authorisation or provider requirements.
INSERT INTO beauty.feature_release_settings(feature,mode) VALUES
 ('marketplace-services','public'), ('marketplace-products','public'),
 ('account-obligations','public'), ('business-suite','owner_only'),
 ('business-protection','owner_only'), ('business-sharing','owner_only'),
 ('business-contacts','owner_only'), ('business-waiting','owner_only'),
 ('business-finance','owner_only'), ('business-analytics','owner_only'),
 ('google-calendar','hidden'), ('microsoft-calendar','hidden'),
 ('apple-calendar','owner_only'), ('universal-calendar','owner_only'),
 ('instagram','hidden'), ('tiktok','hidden'), ('live','hidden'),
 ('academy','hidden'), ('academy-partnerships','hidden'), ('rewards','hidden'),
 ('tattoo-artistry','hidden'), ('body-piercing','hidden');

ALTER TABLE beauty.feature_release_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.feature_release_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE beauty.feature_release_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.feature_release_invitations FORCE ROW LEVEL SECURITY;
ALTER TABLE beauty.feature_release_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.feature_release_audit FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.feature_release_settings,beauty.feature_release_invitations,beauty.feature_release_audit FROM PUBLIC,anon,authenticated,beauty_app;
-- Existing NOLOGIN, NOBYPASSRLS operation role. No direct runtime table access.
GRANT SELECT,UPDATE(mode,revision,updated_at) ON beauty.feature_release_settings TO beauty_admin_ops;
GRANT SELECT,INSERT,UPDATE(expires_at,revoked_at) ON beauty.feature_release_invitations TO beauty_admin_ops;
GRANT SELECT,INSERT ON beauty.feature_release_audit TO beauty_admin_ops;
CREATE POLICY release_settings_read ON beauty.feature_release_settings FOR SELECT TO beauty_admin_ops USING(true);
CREATE POLICY release_settings_write ON beauty.feature_release_settings FOR UPDATE TO beauty_admin_ops
 USING(feature <> 'account-obligations') WITH CHECK(feature <> 'account-obligations');
CREATE POLICY release_invitations_ops ON beauty.feature_release_invitations TO beauty_admin_ops
 USING(feature <> 'account-obligations') WITH CHECK(feature <> 'account-obligations');
CREATE POLICY release_audit_read ON beauty.feature_release_audit FOR SELECT TO beauty_admin_ops USING(true);
CREATE POLICY release_audit_append ON beauty.feature_release_audit FOR INSERT TO beauty_admin_ops
 WITH CHECK(actor_auth_id=beauty.auth_id());

CREATE FUNCTION beauty.owner_release_audit_page(p_before bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.require_owner();
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id DESC),'[]'::jsonb)
  FROM (SELECT * FROM beauty.feature_release_audit
    WHERE p_before IS NULL OR id<p_before ORDER BY id DESC LIMIT 100) a);
END $$;

CREATE FUNCTION beauty.owner_release_overview() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.require_owner();
 RETURN jsonb_build_object('settings',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY feature) FROM beauty.feature_release_settings s),'[]'::jsonb),'invitations',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM beauty.feature_release_invitations i),'[]'::jsonb),'audit',beauty.owner_release_audit_page());
END $$;
CREATE FUNCTION beauty.owner_set_release_mode(p_feature text,p_mode text,p_revision integer,p_reason text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE old_value jsonb; next_revision integer;
BEGIN
 PERFORM beauty.require_owner();
 IF length(btrim(p_reason)) NOT BETWEEN 3 AND 500 OR p_reason IS NULL THEN RAISE EXCEPTION 'INVALID_REASON'; END IF;
 IF p_feature='account-obligations' THEN RAISE EXCEPTION 'IMMUTABLE_FEATURE'; END IF;
 SELECT to_jsonb(s) INTO old_value FROM beauty.feature_release_settings s WHERE feature=p_feature FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FEATURE_NOT_CONFIGURED'; END IF;
 IF (old_value->>'revision')::integer IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'REVISION_CONFLICT'; END IF;
 UPDATE beauty.feature_release_settings SET mode=p_mode,revision=revision+1,updated_at=clock_timestamp()
 WHERE feature=p_feature
 RETURNING revision INTO next_revision;
 INSERT INTO beauty.feature_release_audit(actor_auth_id,feature,action,previous,current_value,reason) VALUES(beauty.auth_id(),p_feature,'set_mode',old_value,jsonb_build_object('mode',p_mode,'revision',next_revision),p_reason);
 RETURN next_revision;
END $$;
REVOKE ALL ON FUNCTION beauty.owner_release_overview(),beauty.owner_set_release_mode(text,text,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.owner_release_overview(),beauty.owner_set_release_mode(text,text,integer,text) TO beauty_app;
-- No grants allow Owner mode changes to alter provider/security/legal acceptance gates.
CREATE FUNCTION beauty.owner_release_invitation(p_feature text,p_user uuid,p_expires timestamptz,p_revoke boolean,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE old_value jsonb; next_value jsonb;
BEGIN
 PERFORM beauty.require_owner();
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 500 OR p_revoke IS NULL THEN RAISE EXCEPTION 'INVALID_REQUEST'; END IF;
 IF p_feature='account-obligations' THEN RAISE EXCEPTION 'IMMUTABLE_FEATURE'; END IF;
 PERFORM 1 FROM beauty.feature_release_settings WHERE feature=p_feature FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FEATURE_NOT_CONFIGURED'; END IF;
 IF NOT p_revoke AND (p_expires IS NULL OR p_expires<=now() OR p_expires>now()+interval '90 days' OR NOT EXISTS(SELECT 1 FROM beauty.users WHERE id=p_user AND status='active' AND deleted_at IS NULL AND (restricted_until IS NULL OR restricted_until<=now()))) THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
 SELECT to_jsonb(i) INTO old_value FROM beauty.feature_release_invitations i WHERE feature=p_feature AND user_id=p_user FOR UPDATE;
 IF p_revoke THEN
  UPDATE beauty.feature_release_invitations SET revoked_at=now() WHERE feature=p_feature AND user_id=p_user RETURNING to_jsonb(feature_release_invitations) INTO next_value;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVITATION_NOT_FOUND'; END IF;
 ELSE
  INSERT INTO beauty.feature_release_invitations(feature,user_id,expires_at) VALUES(p_feature,p_user,p_expires)
  ON CONFLICT(feature,user_id) DO UPDATE SET expires_at=EXCLUDED.expires_at,revoked_at=NULL RETURNING to_jsonb(feature_release_invitations) INTO next_value;
 END IF;
 INSERT INTO beauty.feature_release_audit(actor_auth_id,feature,action,previous,current_value,reason) VALUES(beauty.auth_id(),p_feature,CASE WHEN p_revoke THEN 'revoke_invitation' ELSE 'grant_invitation' END,old_value,next_value,p_reason);
END $$;
REVOKE ALL ON FUNCTION beauty.owner_release_invitation(text,uuid,timestamptz,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.owner_release_invitation(text,uuid,timestamptz,boolean,text) TO beauty_app;

-- The account id alone is insufficient. The authenticated transaction must
-- belong to this active user. No invitation identifiers or history are exposed.
CREATE FUNCTION beauty.feature_release_access(p_feature text,p_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object(
  'mode',(SELECT mode FROM beauty.feature_release_settings WHERE feature=p_feature),
  'invited',EXISTS(
    SELECT 1 FROM beauty.feature_release_invitations i
    JOIN beauty.users u ON u.id=i.user_id
    WHERE i.feature=p_feature AND i.user_id=p_user AND u.auth_id=beauty.auth_id()
      AND u.status='active' AND u.deleted_at IS NULL
      AND (u.restricted_until IS NULL OR u.restricted_until<=statement_timestamp())
      AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp()
  )
 )
$$;
REVOKE ALL ON FUNCTION beauty.owner_release_audit_page(bigint),beauty.feature_release_access(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.owner_release_audit_page(bigint),beauty.feature_release_access(text,uuid) TO beauty_app;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_release_overview() OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_release_audit_page(bigint) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_set_release_mode(text,text,integer,text) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_release_invitation(text,uuid,timestamptz,boolean,text) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.feature_release_access(text,uuid) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
