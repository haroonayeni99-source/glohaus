-- Explicit platform approval unlocks lower-risk authoring without accepting
-- draft commercial terms. Production remains recovery/release gated.
ALTER TABLE beauty.academy_trainers ALTER COLUMN agreement DROP NOT NULL;
ALTER TABLE beauty.academy_trainers ALTER COLUMN accepted_at DROP NOT NULL;
ALTER TABLE beauty.academy_trainers DROP CONSTRAINT academy_trainers_check;
ALTER TABLE beauty.academy_trainers ADD COLUMN platform_application_id uuid REFERENCES beauty.support_requests(id);
GRANT SELECT ON beauty.support_requests,beauty.application_accounts,beauty.application_decisions TO beauty_admin_ops;

-- Private helper: no execute grant to application clients. Never interpret
-- support comments, email text, qualifications or business names as approval.
CREATE FUNCTION beauty.sync_trainer_application(target uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE linked beauty.application_accounts; decision text; source beauty.support_requests;
BEGIN
 SELECT * INTO linked FROM beauty.application_accounts WHERE application_id=target;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('trainer-approval:'||linked.user_id,0));
 IF target IS DISTINCT FROM (SELECT a.application_id FROM beauty.application_accounts a JOIN beauty.application_decisions d ON d.application_id=a.application_id WHERE a.user_id=linked.user_id ORDER BY d.decided_at DESC,d.revision DESC,a.application_id DESC LIMIT 1) THEN RETURN; END IF;
 SELECT * INTO STRICT source FROM beauty.support_requests WHERE id=target;
 SELECT d.decision INTO decision FROM beauty.application_decisions d WHERE d.application_id=target ORDER BY revision DESC LIMIT 1;
 IF decision IS NULL THEN RETURN; END IF;
 -- Bindings cannot silently move to another account/profile or change an
 -- existing independently reviewed trainer's commercial acceptance.
 IF NOT EXISTS(SELECT FROM beauty.professional_profiles p JOIN beauty.users u ON u.id=p.user_id
  JOIN beauty.user_roles r ON r.user_id=u.id AND r.role='professional'
  WHERE p.id=linked.professional_id AND p.user_id=linked.user_id AND u.status='active' AND u.deleted_at IS NULL
  AND (u.restricted_until IS NULL OR u.restricted_until<=now())) THEN
  RAISE EXCEPTION 'APPLICATION_ACCOUNT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement,accepted_at,platform_application_id)
 VALUES(linked.user_id,CASE source.reference WHEN 'Academy application: training organisation' THEN 'partner' ELSE 'trainer' END,
  left(source.name,120),'Private application '||target::text,
  CASE decision WHEN 'approved' THEN 'verified' WHEN 'declined' THEN 'rejected' WHEN 'awaiting_information' THEN 'pending' ELSE 'suspended' END,
  NULL,NULL,NULL,target)
 ON CONFLICT(user_id) DO UPDATE SET
  status=excluded.status,platform_application_id=excluded.platform_application_id;
 -- Existing explicit expiry restrictions, qualification claims and commercial
 -- acceptance are preserved on existing records. New platform records have none.
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.sync_trainer_application(uuid) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.sync_trainer_application(uuid) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;

ALTER FUNCTION beauty.owner_decide_application(uuid,text,text,integer) RENAME TO owner_decide_application_delivery_base;
REVOKE ALL ON FUNCTION beauty.owner_decide_application_delivery_base(uuid,text,text,integer) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.owner_decide_application(target uuid,next_decision text,why text,expected_revision integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE revision integer;
BEGIN
 revision:=beauty.owner_decide_application_delivery_base(target,next_decision,why,expected_revision);
 PERFORM beauty.sync_trainer_application(target);
 RETURN revision;
END $$;
ALTER FUNCTION beauty.link_my_application(uuid,text) RENAME TO link_my_application_receipt_base;
REVOKE ALL ON FUNCTION beauty.link_my_application_receipt_base(uuid,text) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.link_my_application(target uuid,receipt_hash text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.link_my_application_receipt_base(target,receipt_hash);
 PERFORM beauty.sync_trainer_application(target);
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_decide_application(uuid,text,text,integer) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.link_my_application(uuid,text) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_decide_application(uuid,text,text,integer),beauty.link_my_application(uuid,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_decide_application(uuid,text,text,integer),beauty.link_my_application(uuid,text) TO beauty_app;

-- Scoped, exact body substitutions. No payment-worker eligibility or external
-- accreditation checks are relaxed. Explicit expirations remain enforced.
DO $patch$ DECLARE old text; updated text; item record; BEGIN
 SELECT pg_get_functiondef('beauty.academy_manage_base(jsonb,boolean,boolean)'::regprocedure) INTO old;
 updated:=old;
 IF position('AND verified_until>(p->>''ends_at'')::timestamptz' IN updated)=0 THEN RAISE EXCEPTION 'TRAINER_APPROVAL_PATCH_MISMATCH: academy_manage_base(jsonb,boolean,boolean)';END IF;
 updated:=replace(updated,'AND verified_until>(p->>''ends_at'')::timestamptz','AND (verified_until IS NULL OR verified_until>(p->>''ends_at'')::timestamptz)');
 IF position('AND tr.verified_until>ac.ends_at' IN updated)=0 THEN RAISE EXCEPTION 'TRAINER_APPROVAL_PATCH_MISMATCH: academy_manage_base(jsonb,boolean,boolean)';END IF;
 updated:=replace(updated,'AND tr.verified_until>ac.ends_at','AND (tr.verified_until IS NULL OR tr.verified_until>ac.ends_at)');
 IF position('AND t.verified_until>c.ends_at' IN updated)=0 THEN RAISE EXCEPTION 'TRAINER_APPROVAL_PATCH_MISMATCH: academy_manage_base(jsonb,boolean,boolean)';END IF;
 updated:=replace(updated,'AND t.verified_until>c.ends_at','AND (t.verified_until IS NULL OR t.verified_until>c.ends_at)');
 EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_manage_operations_base(jsonb,boolean,boolean)'::regprocedure) INTO old;
 updated:=old;
 IF position('kind=''partner'' AND status=''verified'' AND verified_until>now()' IN updated)=0 THEN RAISE EXCEPTION 'TRAINER_APPROVAL_PATCH_MISMATCH: academy_manage_operations_base(jsonb,boolean,boolean)';END IF;
 updated:=replace(updated,'kind=''partner'' AND status=''verified'' AND verified_until>now()','kind=''partner'' AND status=''verified'' AND (verified_until IS NULL OR verified_until>now())');
 EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_manage(jsonb,boolean,boolean)'::regprocedure) INTO old;
 updated:=old;
 IF position('status=''verified'' AND verified_until>now()' IN updated)=0 THEN RAISE EXCEPTION 'TRAINER_APPROVAL_PATCH_MISMATCH: academy_manage(jsonb,boolean,boolean)';END IF;
 updated:=replace(updated,'status=''verified'' AND verified_until>now()','status=''verified'' AND (verified_until IS NULL OR verified_until>now())');
 EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_overview_base(boolean,boolean,boolean)'::regprocedure) INTO old;
 updated:=old;
 IF position('AND t.verified_until>c.ends_at' IN updated)=0 THEN RAISE EXCEPTION 'TRAINER_APPROVAL_PATCH_MISMATCH: academy_overview_base(boolean,boolean,boolean)';END IF;
 updated:=replace(updated,'AND t.verified_until>c.ends_at','AND (t.verified_until IS NULL OR t.verified_until>c.ends_at)');
 EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_unreviewed_catalogue(boolean)'::regprocedure) INTO old;
 updated:=old;
 IF position('AND t.verified_until>c.ends_at' IN updated)=0 THEN RAISE EXCEPTION 'TRAINER_APPROVAL_PATCH_MISMATCH: academy_unreviewed_catalogue(boolean)';END IF;
 updated:=replace(updated,'AND t.verified_until>c.ends_at','AND (t.verified_until IS NULL OR t.verified_until>c.ends_at)');
 EXECUTE updated;
END $patch$;

-- SQL boundary also rejects checkout for non-payment approval; setting flags
-- accidentally cannot imply that commercial terms have been accepted.
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_nonpayment_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_nonpayment_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p->>'action'='book' AND EXISTS(SELECT FROM beauty.academy_courses c JOIN beauty.academy_trainers t ON t.user_id=c.trainer_id
  WHERE c.id=(p->>'id')::uuid AND (t.agreement IS NULL OR t.accepted_at IS NULL)) THEN
  RAISE EXCEPTION 'COMMERCIAL_TERMS_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN beauty.academy_manage_nonpayment_base(p,partners,klarna);
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;
