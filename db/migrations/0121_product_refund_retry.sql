-- Allow a failed provider refund attempt to be retried without creating
-- duplicate refund decisions or reusing the provider reference.

ALTER TABLE beauty.product_order_refund_decisions
  ADD COLUMN attempt_count integer NOT NULL DEFAULT 1
  CHECK(attempt_count BETWEEN 1 AND 100);

CREATE OR REPLACE FUNCTION beauty.request_product_order_refund(
  target uuid,
  decision_reason text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog
AS $$
DECLARE
  actor uuid;
  actor_professional uuid;
  target_order beauty.product_orders;
  existing beauty.product_order_refund_decisions;
  decision beauty.product_order_refund_decisions;
BEGIN
  SELECT u.id,p.id INTO actor,actor_professional
  FROM beauty.users u
  JOIN beauty.professional_profiles p ON p.user_id=u.id
  JOIN beauty.user_roles r ON r.user_id=u.id AND r.role='professional'
  WHERE u.auth_id=beauty.auth_id()
    AND u.status='active';

  IF length(trim(coalesce(decision_reason,''))) NOT BETWEEN 5 AND 500 THEN
    RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';
  END IF;

  SELECT * INTO target_order
  FROM beauty.product_orders
  WHERE id=target
  FOR UPDATE;

  IF actor IS NULL
    OR actor_professional IS NULL
    OR target_order.id IS NULL
    OR target_order.professional_id<>actor_professional THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;

  SELECT * INTO existing
  FROM beauty.product_order_refund_decisions
  WHERE order_id=target_order.id;

  IF existing.id IS NOT NULL THEN
    IF existing.status='queued' THEN
      IF target_order.status NOT IN('paid','processing','refund_pending')
        OR target_order.shipped_at IS NOT NULL
        OR target_order.stripe_transfer_id IS NOT NULL THEN
        RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';
      END IF;

      RETURN jsonb_build_object(
        'id',existing.id,
        'amountPence',existing.amount_pence,
        'paymentIntentId',target_order.provider_payment_intent_id,
        'status',existing.status,
        'attemptCount',existing.attempt_count
      );
    END IF;

    IF existing.status='failed' THEN
      IF target_order.status NOT IN('paid','processing')
        OR target_order.shipped_at IS NOT NULL
        OR target_order.stripe_transfer_id IS NOT NULL THEN
        RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';
      END IF;

      UPDATE beauty.product_order_refund_decisions
      SET status='queued',
          stripe_refund_id=NULL,
          attempt_count=attempt_count+1,
          previous_status=target_order.status,
          reason=trim(decision_reason),
          updated_at=now()
      WHERE id=existing.id
      RETURNING * INTO decision;

      UPDATE beauty.product_orders
      SET status='refund_pending',updated_at=now()
      WHERE id=target_order.id;

      RETURN jsonb_build_object(
        'id',decision.id,
        'amountPence',decision.amount_pence,
        'paymentIntentId',target_order.provider_payment_intent_id,
        'status',decision.status,
        'attemptCount',decision.attempt_count
      );
    END IF;

    RETURN jsonb_build_object(
      'id',existing.id,
      'amountPence',existing.amount_pence,
      'paymentIntentId',target_order.provider_payment_intent_id,
      'status',existing.status,
      'attemptCount',existing.attempt_count
    );
  END IF;

  IF target_order.status NOT IN('paid','processing')
    OR target_order.shipped_at IS NOT NULL
    OR target_order.stripe_transfer_id IS NOT NULL THEN
    RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';
  END IF;

  INSERT INTO beauty.product_order_refund_decisions(
    order_id,actor_id,previous_status,amount_pence,reason,attempt_count
  ) VALUES(
    target_order.id,actor,target_order.status,target_order.total_pence,
    trim(decision_reason),1
  )
  RETURNING * INTO decision;

  UPDATE beauty.product_orders
  SET status='refund_pending',updated_at=now()
  WHERE id=target_order.id;

  RETURN jsonb_build_object(
    'id',decision.id,
    'amountPence',decision.amount_pence,
    'paymentIntentId',target_order.provider_payment_intent_id,
    'status',decision.status,
    'attemptCount',decision.attempt_count
  );
END $$;
