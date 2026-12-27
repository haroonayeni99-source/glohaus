-- Owner-only reports. Future execution observations never invent historical timestamps.
CREATE TABLE beauty.refund_execution_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,source text NOT NULL,decision_id uuid NOT NULL,previous_status text,status text NOT NULL,amount_pence bigint NOT NULL,observed_at timestamptz NOT NULL DEFAULT clock_timestamp());
ALTER TABLE beauty.refund_execution_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.refund_execution_audit FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.refund_execution_audit FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.observe_refund_execution() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE record jsonb:=to_jsonb(NEW);prior text;
BEGIN
 IF TG_OP='UPDATE' THEN prior:=to_jsonb(OLD)->>'status';END IF;
 IF record->>'status' IN('pending','succeeded','failed','canceled') AND (TG_OP='INSERT' OR prior IS DISTINCT FROM record->>'status') THEN
 INSERT INTO beauty.refund_execution_audit(source,decision_id,previous_status,status,amount_pence) VALUES(TG_ARGV[0],(record->>'id')::uuid,prior,record->>'status',coalesce((record->>'amount_pence')::bigint,(record->>'amount')::bigint));END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION beauty.observe_refund_execution() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE TRIGGER refund_execution_observed AFTER INSERT OR UPDATE OF status ON beauty.refund_decisions FOR EACH ROW EXECUTE FUNCTION beauty.observe_refund_execution('service');
CREATE TRIGGER product_refund_execution_observed AFTER INSERT OR UPDATE OF status ON beauty.product_order_refund_decisions FOR EACH ROW EXECUTE FUNCTION beauty.observe_refund_execution('product');
CREATE TRIGGER academy_refund_execution_observed AFTER INSERT OR UPDATE OF status ON beauty.academy_refund_operations FOR EACH ROW EXECUTE FUNCTION beauty.observe_refund_execution('academy');
CREATE FUNCTION beauty.owner_activity_records() RETURNS TABLE(key text,source text,actor uuid,role text,action text,target_type text,target uuid,reason text,at timestamptz,amount bigint,previous jsonb,updated jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM beauty.require_owner();RETURN QUERY
 SELECT 'legacy:'||a.id::text,'legacy',a.actor_user_id,a.actor_role,a.action,coalesce(a.target_type,'user'),coalesce(a.target_id,a.target_user_id),a.reason,a.created_at,NULL::bigint,NULL::jsonb,NULL::jsonb FROM beauty.admin_audit_logs a
 UNION ALL SELECT 'delegation:'||a.id::text,'delegation',a.actor_id,NULL,a.action,'admin_record',a.target_id,a.explanation,a.created_at,NULL,a.previous,a.current_value FROM beauty.delegated_admin_audit a
 UNION ALL SELECT 'application:'||a.application_id::text||':'||a.revision::text,'application',a.reviewer_id,coalesce(to_jsonb(a)->>'reviewer_role','owner'),'application.'||a.decision,'application',a.application_id,a.reason,a.decided_at,NULL,NULL,jsonb_build_object('status',a.decision,'revision',a.revision) FROM beauty.application_decisions a
 UNION ALL SELECT 'refund:'||a.request_id::text,'refund',a.actor_id,CASE WHEN a.owner_override THEN 'owner' ELSE 'admin' END,'refund.authorised','original_transaction',s.original_id,a.explanation,a.authorised_at,a.amount_pence,NULL,NULL FROM beauty.refund_authority_reservations a JOIN beauty.refund_authority_sources s ON s.id=a.source_id
 UNION ALL SELECT 'academy:'||a.id::text,'academy',a.actor,NULL,'academy.'||a.action,'academy_record',a.target,a.reason,a.created_at,NULL,NULL,NULL FROM beauty.academy_audit a
 UNION ALL SELECT 'support:'||e.id::text,'support',e.actor_id,NULL,'support.'||e.status,'support_case',e.request_id,e.body,e.created_at,NULL,NULL,jsonb_build_object('status',e.status) FROM beauty.support_request_events e WHERE e.actor_id IS NOT NULL
 UNION ALL SELECT 'execution:'||e.id::text,'refund_execution',NULL,'payment_worker','refund.'||e.status,e.source||'_refund',e.decision_id,NULL,e.observed_at,CASE WHEN e.status='succeeded' THEN e.amount_pence END,jsonb_build_object('status',e.previous_status),jsonb_build_object('status',e.status) FROM beauty.refund_execution_audit e;
END $$;
REVOKE ALL ON FUNCTION beauty.owner_activity_records() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_activity_records() TO beauty_admin_ops;
DO $$ DECLARE old text;updated text;start_at integer;end_at integer;BEGIN
 SELECT pg_get_functiondef('beauty.owner_activity_page(jsonb)'::regprocedure) INTO old;
 start_at:=strpos(old,' WITH combined AS(');end_at:=strpos(old,' ), filtered AS(');
 IF start_at=0 OR end_at<=start_at THEN RAISE EXCEPTION 'OWNER_ACTIVITY_SOURCE_PATCH_MISMATCH';END IF;
 updated:=substr(old,1,start_at-1)||' WITH combined AS(SELECT * FROM beauty.owner_activity_records()'||substr(old,end_at);EXECUTE updated;
END $$;
CREATE FUNCTION beauty.owner_admin_performance(filters jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE first_at timestamptz:=coalesce((filters->>'from')::timestamptz,now()-interval '30 days');last_at timestamptz:=coalesce((filters->>'to')::timestamptz,now());result jsonb;
BEGIN
 PERFORM beauty.require_owner();IF first_at>last_at OR last_at-first_at>interval '366 days' THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 WITH events AS MATERIALIZED(SELECT * FROM beauty.owner_activity_records() e WHERE e.at BETWEEN first_at AND last_at),
 successes AS(SELECT DISTINCT ON(target_type,target) target_type,target,amount FROM events WHERE action='refund.succeeded' ORDER BY target_type,target,at DESC),
 people AS(SELECT actor AS id FROM events WHERE actor IS NOT NULL UNION SELECT ur.user_id FROM beauty.user_roles ur WHERE ur.role IN('owner','admin')),
 first_reply AS(SELECT DISTINCT ON(e.request_id) e.request_id,e.actor_id,e.created_at,r.created_at AS received_at,r.response_due_at FROM beauty.support_request_events e JOIN beauty.support_requests r ON r.id=e.request_id WHERE e.actor_id IS NOT NULL AND e.public ORDER BY e.request_id,e.created_at,e.id),
 first_decision AS(SELECT DISTINCT ON(d.application_id) d.application_id,d.reviewer_id,d.decided_at,r.created_at FROM beauty.application_decisions d JOIN beauty.support_requests r ON r.id=d.application_id ORDER BY d.application_id,d.revision),
 workers AS(SELECT p.id,u.display_name,
 (SELECT count(*) FROM events e WHERE e.actor=p.id) AS recorded_events,
 (SELECT count(*) FROM events e WHERE e.actor=p.id AND e.action='application.approved') AS approvals,
 (SELECT count(*) FROM events e WHERE e.actor=p.id AND e.action='application.declined') AS declines,
 (SELECT count(*) FROM events e WHERE e.actor=p.id AND e.action='application.awaiting_information') AS information_requests,
 (SELECT count(*) FROM first_reply r WHERE r.actor_id=p.id AND r.created_at BETWEEN first_at AND last_at) AS first_replies,
 (SELECT avg(extract(epoch FROM(r.created_at-r.received_at))) FROM first_reply r WHERE r.actor_id=p.id AND r.created_at BETWEEN first_at AND last_at AND r.created_at>=r.received_at) AS mean_first_reply_seconds,
 (SELECT count(*) FROM first_reply r WHERE r.actor_id=p.id AND r.created_at BETWEEN first_at AND last_at AND r.created_at>r.response_due_at) AS first_replies_after_due,
 (SELECT avg(extract(epoch FROM(d.decided_at-d.created_at))) FROM first_decision d WHERE d.reviewer_id=p.id AND d.decided_at BETWEEN first_at AND last_at AND d.decided_at>=d.created_at) AS mean_application_response_seconds,
 (SELECT count(DISTINCT target) FROM events e WHERE e.actor=p.id AND e.action='support.resolved') AS cases_resolved,
 (SELECT coalesce(sum(amount),0) FROM events e WHERE e.actor=p.id AND e.action='refund.authorised') AS authorised_refund_pence
 FROM people p JOIN beauty.users u ON u.id=p.id WHERE nullif(filters->>'actor','') IS NULL OR p.id=(filters->>'actor')::uuid)
 SELECT jsonb_build_object('from',first_at,'to',last_at,'workers',coalesce((SELECT jsonb_agg(to_jsonb(w) ORDER BY w.display_name) FROM workers w),'[]'::jsonb),
 'execution',jsonb_build_object('observed_succeeded',(SELECT count(*) FROM successes),'observed_succeeded_pence',(SELECT coalesce(sum(amount),0) FROM successes),'observed_failed',(SELECT count(*) FROM events WHERE action IN('refund.failed','refund.canceled'))),
 'limitations',jsonb_build_array('Event counts are recorded events, not unique tasks or hours worked.','Response durations measure elapsed time from submission, not active handling time; invalid negative chronology is excluded.','Refund execution observations begin when this reporting migration is installed; authorisation is not execution.','Assignment, resolution quality, unrecorded failures and working-hour measures are unavailable and are not scored.')) INTO result;RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.owner_admin_performance(jsonb) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_admin_performance(jsonb) TO beauty_app;
