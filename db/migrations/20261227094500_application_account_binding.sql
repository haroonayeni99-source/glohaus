-- Bind authenticated applicants by their existing private receipt, never by a
-- display name, submitted profile identifier, email text or an Owner comment.
CREATE TABLE beauty.application_accounts(
 application_id uuid PRIMARY KEY REFERENCES beauty.support_requests(id),
 user_id uuid NOT NULL REFERENCES beauty.users(id),
 professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 linked_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE beauty.application_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.application_accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.application_accounts FROM PUBLIC,anon,authenticated,beauty_app;
GRANT SELECT,INSERT ON beauty.application_accounts TO beauty_admin_ops;
CREATE POLICY application_account_ops ON beauty.application_accounts TO beauty_admin_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.link_my_application(target uuid,receipt_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;pro uuid;existing uuid;
BEGIN
 SELECT u.id,p.id INTO actor,pro FROM beauty.users u JOIN beauty.professional_profiles p ON p.user_id=u.id JOIN beauty.user_roles r ON r.user_id=u.id AND r.role='professional' WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 IF actor IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM beauty.support_case(target,receipt_hash,false);
 IF NOT EXISTS(SELECT FROM beauty.support_requests WHERE id=target AND email=(SELECT email FROM beauty.users WHERE id=actor) AND message LIKE 'Professional profile: '||pro::text||E'\n%' AND reference IN('Academy application: independent trainer','Academy application: training organisation')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('application-link:'||target,0));
 SELECT user_id INTO existing FROM beauty.application_accounts WHERE application_id=target;
 IF existing IS NOT NULL AND existing<>actor THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 INSERT INTO beauty.application_accounts(application_id,user_id,professional_id) VALUES(target,actor,pro) ON CONFLICT(application_id) DO NOTHING;
END $$;
CREATE FUNCTION beauty.my_application_case() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;target uuid;hash text;
BEGIN
 SELECT id INTO actor FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active' AND deleted_at IS NULL AND (restricted_until IS NULL OR restricted_until<=now());
 IF actor IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT a.application_id,r.access_hash INTO target,hash FROM beauty.application_accounts a JOIN beauty.support_requests r ON r.id=a.application_id WHERE a.user_id=actor ORDER BY r.created_at DESC,r.id DESC LIMIT 1;
 IF target IS NULL THEN RETURN NULL;END IF;
 RETURN beauty.support_case(target,hash,false);
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.link_my_application(uuid,text) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.my_application_case() OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.link_my_application(uuid,text),beauty.my_application_case() FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.link_my_application(uuid,text),beauty.my_application_case() TO beauty_app;
