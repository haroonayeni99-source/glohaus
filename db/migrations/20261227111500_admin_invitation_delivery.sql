CREATE TABLE beauty.admin_invitation_mail(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),invitation_id uuid UNIQUE NOT NULL REFERENCES beauty.admin_invitations(id),
 attempts integer NOT NULL DEFAULT 0,available_at timestamptz NOT NULL DEFAULT now(),locked_at timestamptz,lease uuid,
 accepted_at timestamptz,provider_id text
);
ALTER TABLE beauty.admin_invitation_mail ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.admin_invitation_mail FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.admin_invitation_mail FROM PUBLIC,anon,authenticated,beauty_app;
GRANT INSERT,SELECT ON beauty.admin_invitation_mail TO beauty_admin_ops;
CREATE POLICY admin_invitation_mail_ops ON beauty.admin_invitation_mail TO beauty_admin_ops USING(true) WITH CHECK(true);
GRANT SELECT,UPDATE ON beauty.admin_invitation_mail TO beauty_payment_worker;
CREATE POLICY admin_invitation_mail_worker ON beauty.admin_invitation_mail TO beauty_payment_worker USING(true) WITH CHECK(true);
GRANT SELECT ON beauty.admin_invitations TO beauty_payment_worker;
CREATE POLICY admin_invitation_delivery_read ON beauty.admin_invitations FOR SELECT TO beauty_payment_worker USING(true);
CREATE FUNCTION beauty.queue_admin_invitation_mail() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN INSERT INTO beauty.admin_invitation_mail(invitation_id) VALUES(NEW.id);RETURN NEW;END $$;
CREATE TRIGGER queue_admin_invitation_mail AFTER INSERT ON beauty.admin_invitations FOR EACH ROW EXECUTE FUNCTION beauty.queue_admin_invitation_mail();
CREATE FUNCTION beauty.claim_admin_invitation_mail() RETURNS TABLE(id uuid,invitation_id uuid,email text,lease uuid) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH batch AS(SELECT j.id FROM beauty.admin_invitation_mail j JOIN beauty.admin_invitations i ON i.id=j.invitation_id WHERE i.revoked_at IS NULL AND i.accepted_at IS NULL AND i.expires_at>now() AND j.accepted_at IS NULL AND j.available_at<=now() AND j.attempts<8 AND (j.locked_at IS NULL OR j.locked_at<now()-interval '5 minutes') ORDER BY j.available_at FOR UPDATE OF j SKIP LOCKED LIMIT 20),claimed AS(UPDATE beauty.admin_invitation_mail j SET locked_at=now(),lease=gen_random_uuid(),attempts=j.attempts+1 FROM batch b WHERE j.id=b.id RETURNING j.id,j.invitation_id,j.lease) SELECT c.id,c.invitation_id,i.email,c.lease FROM claimed c JOIN beauty.admin_invitations i ON i.id=c.invitation_id;
$$;
CREATE FUNCTION beauty.finish_admin_invitation_mail(job uuid,job_lease uuid,provider text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 UPDATE beauty.admin_invitation_mail SET accepted_at=CASE WHEN provider IS NOT NULL THEN now() END,provider_id=provider,locked_at=NULL,lease=NULL,available_at=now()+interval '15 minutes' WHERE id=job AND lease=job_lease AND accepted_at IS NULL;
$$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops,beauty_payment_worker;
ALTER FUNCTION beauty.queue_admin_invitation_mail() OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.claim_admin_invitation_mail() OWNER TO beauty_payment_worker;
ALTER FUNCTION beauty.finish_admin_invitation_mail(uuid,uuid,text) OWNER TO beauty_payment_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops,beauty_payment_worker;
REVOKE ALL ON FUNCTION beauty.queue_admin_invitation_mail(),beauty.claim_admin_invitation_mail(),beauty.finish_admin_invitation_mail(uuid,uuid,text) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.claim_admin_invitation_mail(),beauty.finish_admin_invitation_mail(uuid,uuid,text) TO beauty_payment_worker;
