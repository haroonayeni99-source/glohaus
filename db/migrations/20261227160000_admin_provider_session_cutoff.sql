-- Reject every pre-revocation provider session, including sessions that never
-- visited this application. Do not delete customer sessions or provider tokens.
ALTER TABLE beauty.delegated_admin_access ADD COLUMN sessions_revoked_before timestamptz;
GRANT UPDATE(sessions_revoked_before) ON beauty.delegated_admin_access TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) RENAME TO owner_set_admin_access_cutoff_base;
REVOKE ALL ON FUNCTION beauty.owner_set_admin_access_cutoff_base(uuid,boolean,text[],integer) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.owner_set_admin_access(target uuid,enabled boolean,permissions text[],expected_revision integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result integer;
BEGIN
 result:=beauty.owner_set_admin_access_cutoff_base(target,enabled,permissions,expected_revision);
 IF NOT enabled THEN UPDATE beauty.delegated_admin_access SET sessions_revoked_before=clock_timestamp() WHERE user_id=target;END IF;
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) TO beauty_app;
CREATE OR REPLACE FUNCTION beauty.check_delegated_admin_session(session uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin();cutoff timestamptz;auth_subject text;
BEGIN
 IF EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner') THEN RETURN;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-access:'||actor,0));
 SELECT sessions_revoked_before INTO cutoff FROM beauty.delegated_admin_access WHERE user_id=actor AND enabled;
 IF NOT FOUND OR session IS NULL OR EXISTS(SELECT FROM beauty.delegated_admin_sessions WHERE user_id=actor AND session_id=session AND revoked) THEN
  RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT auth_id INTO auth_subject FROM beauty.users WHERE id=actor;
 IF NOT EXISTS(SELECT FROM auth.sessions s WHERE s.id=session AND s.user_id::text=auth_subject
  AND (s.not_after IS NULL OR s.not_after>now()) AND (cutoff IS NULL OR s.created_at>cutoff)) THEN
  RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 INSERT INTO beauty.delegated_admin_sessions(user_id,session_id) VALUES(actor,session) ON CONFLICT DO NOTHING;
END $$;
-- The tightly scoped private function reads only this caller's provider-session
-- existence/time. No auth-schema SELECT grant is given to the runtime role.
ALTER FUNCTION beauty.check_delegated_admin_session(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION beauty.check_delegated_admin_session(uuid) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.check_delegated_admin_session(uuid) TO beauty_app;
