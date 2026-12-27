-- Isolated-first. No production release or payment authority is activated.
ALTER TABLE beauty.support_email_jobs DROP CONSTRAINT support_email_jobs_kind_check;
ALTER TABLE beauty.support_email_jobs ADD CONSTRAINT support_email_jobs_kind_check CHECK(kind IN('new','reply','appeal','escalation','applicant_decision'));
ALTER TABLE beauty.support_email_jobs ADD COLUMN application_revision integer;
CREATE UNIQUE INDEX application_notification_once ON beauty.support_email_jobs(request_id,application_revision) WHERE kind='applicant_decision';
ALTER FUNCTION beauty.owner_decide_application(uuid,text,text,integer) RENAME TO owner_decide_application_base;
REVOKE ALL ON FUNCTION beauty.owner_decide_application_base(uuid,text,text,integer) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.owner_decide_application(target uuid,next_decision text,why text,expected_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE revision integer;
BEGIN
 revision:=beauty.owner_decide_application_base(target,next_decision,why,expected_revision);
 UPDATE beauty.support_requests SET status=CASE WHEN next_decision='awaiting_information' THEN 'awaiting_customer' WHEN next_decision IN('declined','revoked') THEN 'resolved' ELSE 'under_review' END,updated_at=now(),first_response_at=coalesce(first_response_at,now()) WHERE id=target;
 INSERT INTO beauty.support_request_events(request_id,actor_id,status,body,public) SELECT target,beauty.require_owner(),status,'Application decision: '||replace(next_decision,'_',' ')||E'\n'||why,true FROM beauty.support_requests WHERE id=target;
 INSERT INTO beauty.support_email_jobs(request_id,kind,application_revision) VALUES(target,'applicant_decision',revision);
 RETURN revision;
END $$;
CREATE FUNCTION beauty.application_notification(job uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('email',r.email,'decision',d.decision) FROM beauty.support_email_jobs j JOIN beauty.support_requests r ON r.id=j.request_id JOIN beauty.application_decisions d ON d.application_id=j.request_id AND d.revision=j.application_revision WHERE j.id=job AND j.kind='applicant_decision' AND j.accepted_at IS NULL;
$$;
CREATE FUNCTION beauty.owner_application_requests() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.require_owner();
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'email',r.email,'topic',r.topic,'reference',r.reference,'message',r.message,'status',r.status,'created_at',r.created_at) ORDER BY r.created_at DESC,r.id) FROM beauty.support_requests r WHERE r.reference IN('Academy application: independent trainer','Academy application: training organisation')),'[]'::jsonb);
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_decide_application(uuid,text,text,integer) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_application_requests() OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.application_notification(uuid) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
GRANT SELECT ON beauty.support_email_jobs TO beauty_admin_ops;
CREATE POLICY support_email_admin_read ON beauty.support_email_jobs FOR SELECT TO beauty_admin_ops USING(true);
REVOKE ALL ON FUNCTION beauty.owner_decide_application(uuid,text,text,integer),beauty.owner_application_requests(),beauty.application_notification(uuid) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_decide_application(uuid,text,text,integer),beauty.owner_application_requests() TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.application_notification(uuid) TO beauty_payment_worker;
ALTER FUNCTION beauty.support_case(uuid,text,boolean) RENAME TO support_case_application_base;
REVOKE ALL ON FUNCTION beauty.support_case_application_base(uuid,text,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.support_case_application_base(uuid,text,boolean) TO beauty_admin_ops;
CREATE FUNCTION beauty.support_case(target uuid,token_hash text,staff boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb; decision jsonb;
BEGIN
 data:=beauty.support_case_application_base(target,token_hash,staff);
 SELECT jsonb_build_object('decision',d.decision,'decided_at',d.decided_at,'reason',d.reason,'revision',d.revision) INTO decision FROM beauty.application_decisions d WHERE d.application_id=target ORDER BY d.revision DESC LIMIT 1;
 RETURN CASE WHEN decision IS NULL THEN data ELSE data||jsonb_build_object('applicationDecision',decision) END;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.support_case(uuid,text,boolean) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.support_case(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.support_case(uuid,text,boolean) TO beauty_app;
