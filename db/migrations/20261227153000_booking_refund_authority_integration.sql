-- Atomic authority reservation around the existing booking appeal/refund
-- lifecycle. Original booking, not appeal/dispute IDs, is the cumulative source.
CREATE FUNCTION beauty.resolve_refund_appeal_with_authority(target uuid,approved boolean,percentage integer,decision_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('refunds.authorise',decision_reason,true);
 a beauty.refund_appeals;p beauty.payments;d beauty.refund_decisions;
 source uuid;baseline bigint;managed bigint;resolution jsonb;authority jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT * INTO a FROM beauty.refund_appeals WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 SELECT * INTO p FROM beauty.payments WHERE booking_id=a.booking_id FOR UPDATE;
 SELECT * INTO d FROM beauty.refund_decisions WHERE id=a.refund_decision_id FOR UPDATE;
 -- Safe same-decision retry uses the same processor idempotency key. It never
 -- consumes a second daily allowance or manufactures a new original payment.
 IF a.status='approved' AND approved IS TRUE AND d.refund_percent=percentage AND EXISTS(
  SELECT FROM beauty.refund_authority_reservations r WHERE r.request_id=d.id AND
   (r.actor_id=actor OR EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner'))
 ) THEN RETURN jsonb_build_object('decisionId',d.id,'amountPence',d.amount_pence,'paymentIntentId',p.stripe_payment_intent_id,'status',d.status,'replayed',true);END IF;
 resolution:=beauty.resolve_refund_appeal(target,approved,percentage,decision_reason);
 IF coalesce((resolution->>'amountPence')::bigint,0)=0 THEN RETURN resolution;END IF;
 -- Existing successful managed refunds are already represented by their
 -- reservations. Subtract them from the external/refunded baseline to avoid
 -- double counting, while preserving refunds made outside this authority flow.
 SELECT coalesce(sum(r.amount_pence),0) INTO managed FROM beauty.refund_authority_reservations r
 JOIN beauty.refund_authority_sources s ON s.id=r.source_id
 JOIN beauty.refund_decisions rd ON rd.id=r.request_id AND rd.status='succeeded'
 WHERE s.kind='booking' AND s.original_id=a.booking_id;
 baseline:=greatest(0,p.refunded_pence-managed);
 INSERT INTO beauty.refund_authority_sources(kind,original_id,captured_pence,prior_refunded_pence,provider_recoverable_pence)
 VALUES('booking',a.booking_id,p.captured_pence,baseline,0)
 ON CONFLICT(kind,original_id) DO UPDATE SET captured_pence=excluded.captured_pence,prior_refunded_pence=excluded.prior_refunded_pence
 RETURNING id INTO source;
 authority:=beauty.reserve_refund_authority((resolution->>'decisionId')::uuid,source,(resolution->>'amountPence')::bigint,decision_reason);
 IF (authority->>'reserved')::boolean IS DISTINCT FROM true THEN
  -- Roll back the appeal resolution, queue and audit together. The existing
  -- appeal stays open for an Owner decision and no processor call is eligible.
  RAISE EXCEPTION 'OWNER_REFUND_APPROVAL_REQUIRED' USING ERRCODE='22023';
 END IF;
 RETURN resolution||jsonb_build_object('authority',authority);
END $$;
REVOKE ALL ON FUNCTION beauty.resolve_refund_appeal_with_authority(uuid,boolean,integer,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.resolve_refund_appeal_with_authority(uuid,boolean,integer,text) TO beauty_app;
