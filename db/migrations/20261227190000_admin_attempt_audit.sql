-- Future failure observations survive the failed business transaction. No
-- historical attempts or private request/error payloads are reconstructed.
CREATE TABLE beauty.admin_attempt_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid NOT NULL REFERENCES beauty.users(id),actor_role text NOT NULL,
 scope text NOT NULL CHECK(scope IN('owner','unmapped','applications.view','professionals.approve','trainers.approve','documents.review','professionals.suspend','courses.manage','certificates.review','enquiries.manage','complaints.manage','refunds.authorise','content.moderate')),
 error_code text NOT NULL CHECK(error_code IN('denied','mfa_required','invalid_request','revision_conflict','request_failed')),created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX admin_attempt_rate ON beauty.admin_attempt_audit(actor_id,scope,created_at);
ALTER TABLE beauty.admin_attempt_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.admin_attempt_audit FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.admin_attempt_audit FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.record_admin_attempt(operation text,result_code text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;snapshot text;
BEGIN
 SELECT u.id,CASE WHEN EXISTS(SELECT FROM beauty.user_roles r WHERE r.user_id=u.id AND r.role='owner') THEN 'owner' WHEN EXISTS(SELECT FROM beauty.user_roles r WHERE r.user_id=u.id AND r.role='admin') THEN 'admin' ELSE 'user' END INTO actor,snapshot FROM beauty.users u WHERE u.auth_id=beauty.auth_id();
 IF actor IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF operation NOT IN('owner','unmapped','applications.view','professionals.approve','trainers.approve','documents.review','professionals.suspend','courses.manage','certificates.review','enquiries.manage','complaints.manage','refunds.authorise','content.moderate') OR result_code NOT IN('denied','mfa_required','invalid_request','revision_conflict','request_failed') OR operation IS NULL OR result_code IS NULL THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-attempt:'||actor::text||':'||operation,0));
 IF (SELECT count(*) FROM beauty.admin_attempt_audit a WHERE a.actor_id=actor AND a.scope=operation AND a.created_at>clock_timestamp()-interval '1 minute')>=5 THEN RETURN false;END IF;
 INSERT INTO beauty.admin_attempt_audit(actor_id,actor_role,scope,error_code) VALUES(actor,snapshot,operation,result_code);RETURN true;
END $$;
REVOKE ALL ON FUNCTION beauty.record_admin_attempt(text,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.record_admin_attempt(text,text) TO beauty_app;
ALTER FUNCTION beauty.owner_activity_records() RENAME TO owner_activity_records_before_attempts;
REVOKE ALL ON FUNCTION beauty.owner_activity_records_before_attempts() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.owner_activity_records() RETURNS TABLE(key text,source text,actor uuid,role text,action text,target_type text,target uuid,reason text,at timestamptz,amount bigint,previous jsonb,updated jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM beauty.require_owner();RETURN QUERY
 SELECT * FROM beauty.owner_activity_records_before_attempts()
 UNION ALL SELECT 'admin-attempt:'||a.id::text,'admin_attempt',a.actor_id,a.actor_role,'admin_attempt.'||a.error_code,'administrative_scope',NULL::uuid,a.scope,a.created_at,NULL::bigint,NULL::jsonb,NULL::jsonb FROM beauty.admin_attempt_audit a;
END $$;
REVOKE ALL ON FUNCTION beauty.owner_activity_records() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_activity_records() TO beauty_admin_ops;
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.owner_admin_performance(jsonb)'::regprocedure) INTO old;
 updated:=replace(old,'AS information_requests,', 'AS information_requests,
 (SELECT count(*) FROM events e WHERE e.actor=p.id AND e.source=''admin_attempt'') AS administrative_failures,
 (SELECT count(*) FROM events e WHERE e.actor=p.id AND e.action IN(''admin_attempt.denied'',''admin_attempt.mfa_required'')) AS access_denials,');
 IF old=updated THEN RAISE EXCEPTION 'ADMIN_ATTEMPT_METRIC_PATCH_MISMATCH';END IF;
 updated:=replace(updated,'''Assignment, resolution quality, unrecorded failures and working-hour measures are unavailable and are not scored.''', '''Assignment, resolution quality, unrecorded failures and working-hour measures are unavailable and are not scored.'',''Failure observations start with this reporting release and are capped at five per actor/scope/minute; unauthenticated and downstream provider failures are not captured here.''');
 EXECUTE updated;
END $$;
