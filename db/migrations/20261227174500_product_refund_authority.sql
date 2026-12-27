-- Full refunds of existing eligible unshipped/untransferred product orders.
-- No new commercial terms, payout timing or live activation.
CREATE FUNCTION beauty.admin_product_refund_with_authority(target uuid,why text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('refunds.authorise',why,true);
 o beauty.product_orders;d beauty.product_order_refund_decisions;source uuid;authority jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT * INTO o FROM beauty.product_orders WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 SELECT * INTO d FROM beauty.product_order_refund_decisions WHERE order_id=target FOR UPDATE;
 IF FOUND THEN
  IF NOT EXISTS(SELECT FROM beauty.refund_authority_reservations r WHERE r.request_id=d.id AND
   (r.actor_id=actor OR EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner'))) THEN
   RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('id',d.id,'amountPence',d.amount_pence,'paymentIntentId',o.provider_payment_intent_id,'status',d.status,'replayed',true);
 END IF;
 IF o.status NOT IN('paid','processing') OR o.shipped_at IS NOT NULL OR o.stripe_transfer_id IS NOT NULL THEN
  RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';END IF;
 INSERT INTO beauty.product_order_refund_decisions(order_id,actor_id,previous_status,amount_pence,reason)
 VALUES(target,actor,o.status,o.total_pence,trim(why)) RETURNING * INTO d;
 INSERT INTO beauty.refund_authority_sources(kind,original_id,captured_pence,prior_refunded_pence,provider_recoverable_pence)
 VALUES('order',target,o.total_pence,0,0)
 ON CONFLICT(kind,original_id) DO UPDATE SET captured_pence=excluded.captured_pence RETURNING id INTO source;
 authority:=beauty.reserve_refund_authority(d.id,source,d.amount_pence,why);
 IF (authority->>'reserved')::boolean IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'OWNER_REFUND_APPROVAL_REQUIRED' USING ERRCODE='22023';END IF;
 UPDATE beauty.product_orders SET status='refund_pending',updated_at=now() WHERE id=target;
 INSERT INTO beauty.delegated_admin_audit(actor_id,action,target_id,current_value,explanation)
 VALUES(actor,'product_refund.authorised',target,jsonb_build_object('status','refund_pending','amountPence',d.amount_pence),why);
 RETURN jsonb_build_object('id',d.id,'amountPence',d.amount_pence,'paymentIntentId',o.provider_payment_intent_id,'status',d.status,'authority',authority);
END $$;
REVOKE ALL ON FUNCTION beauty.admin_product_refund_with_authority(uuid,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.admin_product_refund_with_authority(uuid,text) TO beauty_app;
CREATE FUNCTION beauty.admin_product_refund_queue() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.require_admin_permission('refunds.authorise',NULL,false);
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.updated_at DESC) FROM (
 SELECT o.id,o.professional_name,o.total_pence,o.status,o.updated_at,d.status AS refund_status
 FROM beauty.product_orders o LEFT JOIN beauty.product_order_refund_decisions d ON d.order_id=o.id
 WHERE (o.status IN('paid','processing') AND o.shipped_at IS NULL AND o.stripe_transfer_id IS NULL)
 OR EXISTS(SELECT FROM beauty.refund_authority_reservations r WHERE r.request_id=d.id)
 ORDER BY o.updated_at DESC,o.id LIMIT 100
 )q),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION beauty.admin_product_refund_queue() FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.admin_product_refund_queue() TO beauty_app;
