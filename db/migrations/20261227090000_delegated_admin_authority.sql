-- Preparatory capabilities only. Existing admin routes must be individually
-- integrated and verified before delegation is activated. No role grants here.
CREATE TABLE beauty.delegated_admin_access(
 user_id uuid PRIMARY KEY REFERENCES beauty.users(id), enabled boolean NOT NULL DEFAULT false,
 permissions text[] NOT NULL DEFAULT '{}', revision integer NOT NULL DEFAULT 1,
 CHECK(permissions <@ ARRAY['applications.view','professionals.approve','trainers.approve','documents.review','professionals.suspend','courses.manage','certificates.review','enquiries.manage','complaints.manage','refunds.authorise','content.moderate']::text[])
);
CREATE TABLE beauty.delegated_admin_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid NOT NULL REFERENCES beauty.users(id),
 action text NOT NULL,target_id uuid NOT NULL,previous jsonb,current_value jsonb NOT NULL,
 explanation text,created_at timestamptz NOT NULL DEFAULT now()
);
DO $$ DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['delegated_admin_access','delegated_admin_audit'] LOOP
 EXECUTE format('ALTER TABLE beauty.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE beauty.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON beauty.%I FROM PUBLIC,anon,authenticated,beauty_app',t);
 EXECUTE format('GRANT SELECT,INSERT ON beauty.%I TO beauty_admin_ops',t);
 EXECUTE format('CREATE POLICY delegated_ops ON beauty.%I TO beauty_admin_ops USING(true) WITH CHECK(true)',t);
END LOOP;END $$;
GRANT UPDATE ON beauty.delegated_admin_access TO beauty_admin_ops;
GRANT USAGE,SELECT ON SEQUENCE beauty.delegated_admin_audit_id_seq TO beauty_admin_ops;
CREATE FUNCTION beauty.owner_set_admin_access(target uuid,enabled boolean,permissions text[],expected_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner();old_value jsonb;next_revision integer;
BEGIN
 -- Owner accounts can never be delegated, suspended or modified by this path.
 IF target=actor OR EXISTS(SELECT FROM beauty.user_roles WHERE user_id=target AND role='owner') OR NOT EXISTS(SELECT FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id WHERE u.id=target AND u.status='active' AND u.deleted_at IS NULL AND r.role='admin') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-access:'||target,0));
 SELECT to_jsonb(a) INTO old_value FROM beauty.delegated_admin_access a WHERE user_id=target FOR UPDATE;
 IF coalesce((old_value->>'revision')::int,0) IS DISTINCT FROM expected_revision THEN RAISE EXCEPTION 'REVISION_CONFLICT' USING ERRCODE='40001';END IF;
 next_revision:=expected_revision+1;
 INSERT INTO beauty.delegated_admin_access(user_id,enabled,permissions,revision) VALUES(target,enabled,permissions,next_revision)
 ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,permissions=excluded.permissions,revision=excluded.revision;
 INSERT INTO beauty.delegated_admin_audit(actor_id,action,target_id,previous,current_value) VALUES(actor,'admin_access',target,old_value,jsonb_build_object('enabled',enabled,'permissions',permissions,'revision',next_revision));
 RETURN next_revision;
END $$;
CREATE FUNCTION beauty.require_admin_permission(capability text,explanation text DEFAULT NULL,material boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 IF EXISTS(SELECT FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id WHERE u.auth_id=beauty.auth_id() AND r.role='owner') THEN RETURN beauty.require_owner();END IF;
 actor:=beauty.require_admin();
 IF NOT EXISTS(SELECT FROM beauty.delegated_admin_access WHERE user_id=actor AND enabled AND capability=ANY(permissions)) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF material AND (length(trim(coalesce(explanation,'')))<10 OR array_length(regexp_split_to_array(trim(coalesce(explanation,'')),E'\\s+'),1)<3) THEN RAISE EXCEPTION 'EXPLANATION_REQUIRED' USING ERRCODE='22023';END IF;
 RETURN actor;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.require_admin_permission(text,text,boolean) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer),beauty.require_admin_permission(text,text,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer),beauty.require_admin_permission(text,text,boolean) TO beauty_app;
