-- Application-admin session invalidation. It does not delete customer sessions
-- or claim to revoke provider tokens. Enforce on every admin entry point before
-- enabling delegation; source feature gate remains off until rollout acceptance.
CREATE TABLE beauty.delegated_admin_sessions(
 user_id uuid NOT NULL REFERENCES beauty.users(id),session_id uuid NOT NULL,
 revoked boolean NOT NULL DEFAULT false,first_seen timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,session_id)
);
ALTER TABLE beauty.delegated_admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.delegated_admin_sessions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.delegated_admin_sessions FROM PUBLIC,anon,authenticated,beauty_app;
GRANT SELECT,INSERT,UPDATE(revoked) ON beauty.delegated_admin_sessions TO beauty_admin_ops;
CREATE POLICY delegated_admin_sessions_ops ON beauty.delegated_admin_sessions TO beauty_admin_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.check_delegated_admin_session(session uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin();
BEGIN
 IF EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner') THEN RETURN;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-access:'||actor,0));
 IF session IS NULL OR NOT EXISTS(SELECT FROM beauty.delegated_admin_access WHERE user_id=actor AND enabled) OR EXISTS(SELECT FROM beauty.delegated_admin_sessions WHERE user_id=actor AND session_id=session AND revoked) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 INSERT INTO beauty.delegated_admin_sessions(user_id,session_id) VALUES(actor,session) ON CONFLICT DO NOTHING;
END $$;
ALTER FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) RENAME TO owner_set_admin_access_session_base;
REVOKE ALL ON FUNCTION beauty.owner_set_admin_access_session_base(uuid,boolean,text[],integer) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.owner_set_admin_access(target uuid,enabled boolean,permissions text[],expected_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result integer;
BEGIN
 result:=beauty.owner_set_admin_access_session_base(target,enabled,permissions,expected_revision);
 IF NOT enabled THEN UPDATE beauty.delegated_admin_sessions SET revoked=true WHERE user_id=target;END IF;
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.check_delegated_admin_session(uuid) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.check_delegated_admin_session(uuid),beauty.owner_set_admin_access(uuid,boolean,text[],integer) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.check_delegated_admin_session(uuid),beauty.owner_set_admin_access(uuid,boolean,text[],integer) TO beauty_app;
