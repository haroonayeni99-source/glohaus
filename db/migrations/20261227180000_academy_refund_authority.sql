-- Original-booking authority across deposit/balance receipts. No payment activation.
CREATE TABLE beauty.academy_refund_authority_links(case_id uuid NOT NULL REFERENCES beauty.academy_cases(id),decision_version integer NOT NULL,request_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),PRIMARY KEY(case_id,decision_version));
ALTER TABLE beauty.academy_refund_authority_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_refund_authority_links FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_refund_authority_links FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.academy_prepare_refunds(uuid)'::regprocedure) INTO old;
 updated:=replace(old,'FUNCTION beauty.academy_prepare_refunds(', 'FUNCTION beauty.academy_prepare_refunds_scoped_base(');
 updated:=replace(updated,'PERFORM beauty.require_owner();','PERFORM beauty.require_admin_permission(''refunds.authorise'',(SELECT resolution FROM beauty.academy_cases WHERE booking_id=target AND kind=''refund'' AND status=''approved''),true);');
 IF old=updated OR strpos(updated,'FUNCTION beauty.academy_prepare_refunds_scoped_base(')=0 OR strpos(updated,'PERFORM beauty.require_owner();')>0 THEN RAISE EXCEPTION 'ACADEMY_REFUND_SCOPE_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_prepare_refunds_scoped_base(uuid) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_authorise_refund(target uuid,amount bigint,why text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('refunds.authorise',why,true);b beauty.academy_bookings;f beauty.academy_finance;c beauty.academy_cases;source uuid;request uuid;authority jsonb;managed bigint;baseline bigint;prior_actor uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT * INTO b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 IF NOT FOUND OR actor IN(b.learner_id,b.trainer_id) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 SELECT * INTO c FROM beauty.academy_cases WHERE booking_id=target AND kind='refund' FOR UPDATE;
 IF NOT FOUND OR amount IS NULL OR amount<=0 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 IF c.status='approved' THEN
  SELECT l.request_id,r.actor_id INTO request,prior_actor FROM beauty.academy_refund_authority_links l JOIN beauty.refund_authority_reservations r ON r.request_id=l.request_id WHERE l.case_id=c.id AND l.decision_version=c.decision_version;
  IF request IS NULL OR amount IS DISTINCT FROM c.approved_refund_pence OR (prior_actor<>actor AND NOT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner')) THEN RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='22023';END IF;
  RETURN beauty.academy_prepare_refunds_scoped_base(target);
 END IF;
 IF c.status<>'open' OR amount>f.paid-f.refunded_pence-coalesce((SELECT sum(o.amount) FROM beauty.academy_refund_operations o WHERE o.booking_id=target AND o.status IN('queued','pending')),0) THEN RAISE EXCEPTION 'REFUND_EXCEEDS_ELIGIBILITY' USING ERRCODE='22023';END IF;
 SELECT coalesce(sum(r.amount_pence),0) INTO managed FROM beauty.academy_refund_authority_links l JOIN beauty.refund_authority_reservations r ON r.request_id=l.request_id JOIN beauty.academy_cases ac ON ac.id=l.case_id WHERE ac.booking_id=target AND EXISTS(SELECT FROM beauty.academy_refund_operations o WHERE o.case_id=l.case_id AND o.decision_version=l.decision_version) AND NOT EXISTS(SELECT FROM beauty.academy_refund_operations o WHERE o.case_id=l.case_id AND o.decision_version=l.decision_version AND o.status<>'succeeded');
 baseline:=greatest(0,f.refunded_pence-managed);
 INSERT INTO beauty.refund_authority_sources(kind,original_id,captured_pence,prior_refunded_pence,provider_recoverable_pence) VALUES('academy_booking',target,f.paid,baseline,0) ON CONFLICT(kind,original_id) DO UPDATE SET captured_pence=excluded.captured_pence,prior_refunded_pence=excluded.prior_refunded_pence RETURNING id INTO source;
 INSERT INTO beauty.academy_refund_authority_links(case_id,decision_version) VALUES(c.id,c.decision_version+1) RETURNING request_id INTO request;
 authority:=beauty.reserve_refund_authority(request,source,amount,why);
 IF (authority->>'reserved')::boolean IS DISTINCT FROM true THEN RAISE EXCEPTION 'OWNER_REFUND_APPROVAL_REQUIRED' USING ERRCODE='22023';END IF;
 UPDATE beauty.academy_cases SET status='approved',resolution=why,approved_refund_pence=amount,decision_version=decision_version+1 WHERE id=c.id;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'authoriseRefund',c.id,why);
 RETURN beauty.academy_prepare_refunds_scoped_base(target);
END $$;
REVOKE ALL ON FUNCTION beauty.academy_authorise_refund(uuid,bigint,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_authorise_refund(uuid,bigint,text) TO beauty_app;
CREATE FUNCTION beauty.academy_refund_authority_queue() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('refunds.authorise');
BEGIN RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('bookingId',b.id,'caseId',ac.id,'title',c.title,'reason',ac.reason,'status',ac.status,'approvedPence',ac.approved_refund_pence,'refundablePence',greatest(0,f.paid-f.refunded_pence-coalesce((SELECT sum(o.amount) FROM beauty.academy_refund_operations o WHERE o.booking_id=b.id AND o.status IN('queued','pending')),0))) ORDER BY ac.created_at) FROM beauty.academy_cases ac JOIN beauty.academy_bookings b ON b.id=ac.booking_id JOIN beauty.academy_courses c ON c.id=b.course_id JOIN beauty.academy_finance f ON f.booking_id=b.id WHERE ac.kind='refund' AND ac.status IN('open','approved') AND actor NOT IN(b.learner_id,b.trainer_id)),'[]'::jsonb);END $$;
REVOKE ALL ON FUNCTION beauty.academy_refund_authority_queue() FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_refund_authority_queue() TO beauty_app;
