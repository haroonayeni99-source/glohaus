-- Additive only. Production requires verified recovery. This records platform
-- application decisions; it does not grant accreditation or payment authority.
CREATE TABLE beauty.application_decisions(
 application_id uuid NOT NULL REFERENCES beauty.support_requests(id),
 revision integer NOT NULL CHECK(revision>0),
 decision text NOT NULL CHECK(decision IN('approved','declined','awaiting_information','suspended','revoked')),
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 5 AND 1000),
 reviewer_id uuid NOT NULL REFERENCES beauty.users(id),
 decided_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(application_id,revision)
);
ALTER TABLE beauty.application_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.application_decisions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.application_decisions FROM PUBLIC,anon,authenticated,beauty_app;
GRANT SELECT,INSERT ON beauty.application_decisions TO beauty_admin_ops;
CREATE POLICY application_decision_ops ON beauty.application_decisions TO beauty_admin_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.owner_application_decisions() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM beauty.require_owner();RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('application_id',d.application_id,'revision',d.revision,'decision',d.decision,'reason',d.reason,'reviewer',u.display_name,'decided_at',d.decided_at) ORDER BY d.decided_at DESC,d.revision DESC) FROM beauty.application_decisions d JOIN beauty.users u ON u.id=d.reviewer_id),'[]'::jsonb);END $$;
CREATE FUNCTION beauty.owner_decide_application(target uuid,next_decision text,why text,expected_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner();current_revision integer;previous text;
BEGIN
 PERFORM 1 FROM beauty.support_requests WHERE id=target AND reference IN('Academy application: independent trainer','Academy application: training organisation') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 SELECT revision,decision INTO current_revision,previous FROM beauty.application_decisions WHERE application_id=target ORDER BY revision DESC LIMIT 1;
 current_revision:=coalesce(current_revision,0);
 IF current_revision IS DISTINCT FROM expected_revision THEN RAISE EXCEPTION 'REVISION_CONFLICT' USING ERRCODE='40001';END IF;
 IF next_decision IN('suspended','revoked') AND coalesce(previous,'') NOT IN('approved','suspended') THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';END IF;
 INSERT INTO beauty.application_decisions(application_id,revision,decision,reason,reviewer_id) VALUES(target,current_revision+1,next_decision,why,actor);
 RETURN current_revision+1;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_application_decisions() OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_decide_application(uuid,text,text,integer) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_application_decisions(),beauty.owner_decide_application(uuid,text,text,integer) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.owner_application_decisions(),beauty.owner_decide_application(uuid,text,text,integer) TO beauty_app;
