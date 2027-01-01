-- Serialize Shop checkout preparation with every cart mutation for the same customer.
-- This prevents a cart update from racing the checkout snapshot/stock reservation.

CREATE OR REPLACE FUNCTION beauty.prepare_shop_checkout() RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog
AS $$
DECLARE
  actor uuid;
  existing uuid;
  checkout_id uuid;
  total integer;
  fee beauty.financial_fee_rules;
BEGIN
  SELECT u.id INTO actor
  FROM beauty.users u
  JOIN beauty.user_roles r ON r.user_id=u.id AND r.role='customer'
  WHERE u.auth_id=beauty.auth_id()
    AND u.status='active';

  IF actor IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('shop-cart:'||actor::text,0)
  );

  FOR existing IN
    SELECT id FROM beauty.shop_checkouts
    WHERE customer_id=actor
      AND status IN('reserved','checkout_created')
      AND expires_at<=now()
    FOR UPDATE
  LOOP
    PERFORM beauty.release_shop_checkout(existing,NULL,'expired');
  END LOOP;

  SELECT id INTO existing
  FROM beauty.shop_checkouts
  WHERE customer_id=actor
    AND status IN('reserved','checkout_created')
    AND expires_at>now()
  LIMIT 1;

  IF existing IS NOT NULL THEN
    RETURN beauty.shop_checkout_payload(existing);
  END IF;

  SELECT * INTO fee
  FROM beauty.financial_fee_rules
  WHERE transaction_kind='product'
    AND category_key IS NULL
    AND fee_payer='professional'
    AND active
    AND effective_from<=now()
    AND (effective_until IS NULL OR effective_until>now())
  ORDER BY effective_from DESC,id DESC
  LIMIT 1;

  IF fee.id IS NULL THEN
    RAISE EXCEPTION 'SHOP_FEE_RULE_REQUIRED' USING ERRCODE='22023';
  END IF;

  PERFORM 1
  FROM beauty.products p
  JOIN beauty.cart_items ci ON ci.product_id=p.id
  WHERE ci.customer_id=actor
  ORDER BY p.id
  FOR UPDATE OF p;

  IF NOT EXISTS(SELECT 1 FROM beauty.cart_items WHERE customer_id=actor) THEN
    RAISE EXCEPTION 'EMPTY_CART' USING ERRCODE='22023';
  END IF;

  IF EXISTS(
    SELECT 1
    FROM beauty.cart_items ci
    JOIN beauty.products p ON p.id=ci.product_id
    JOIN beauty.professional_profiles pro ON pro.id=p.professional_id
    JOIN beauty.users owner ON owner.id=pro.user_id
    LEFT JOIN beauty.professional_financial_controls controls
      ON controls.professional_id=pro.id
    WHERE ci.customer_id=actor
      AND (
        p.publication_status<>'published'
        OR p.stock_quantity<ci.quantity
        OR pro.publication_status<>'published'
        OR owner.status<>'active'
        OR coalesce(controls.selling_blocked,false)
      )
  ) THEN
    RAISE EXCEPTION 'CART_UNAVAILABLE' USING ERRCODE='22023';
  END IF;

  SELECT sum(p.price_pence*ci.quantity)::integer INTO total
  FROM beauty.cart_items ci
  JOIN beauty.products p ON p.id=ci.product_id
  WHERE ci.customer_id=actor;

  INSERT INTO beauty.shop_checkouts(
    customer_id,fee_rule_id,fee_percentage_basis_points,fee_fixed_pence,
    fee_minimum_pence,fee_maximum_pence,amount_pence,expires_at
  ) VALUES(
    actor,fee.id,fee.percentage_basis_points,fee.fixed_fee_pence,
    fee.minimum_fee_pence,fee.maximum_fee_pence,total,now()+interval '40 minutes'
  ) RETURNING id INTO checkout_id;

  INSERT INTO beauty.shop_checkout_items(
    checkout_id,product_id,professional_id,professional_name,image_asset_id,
    product_name,unit_price_pence,quantity,line_total_pence
  )
  SELECT
    checkout_id,p.id,p.professional_id,pro.business_name,p.image_asset_id,
    p.name,p.price_pence,ci.quantity,p.price_pence*ci.quantity
  FROM beauty.cart_items ci
  JOIN beauty.products p ON p.id=ci.product_id
  JOIN beauty.professional_profiles pro ON pro.id=p.professional_id
  WHERE ci.customer_id=actor;

  UPDATE beauty.products p
  SET stock_quantity=p.stock_quantity-ci.quantity,
      updated_at=now()
  FROM beauty.cart_items ci
  WHERE ci.customer_id=actor
    AND ci.product_id=p.id;

  RETURN beauty.shop_checkout_payload(checkout_id);
END $$;
