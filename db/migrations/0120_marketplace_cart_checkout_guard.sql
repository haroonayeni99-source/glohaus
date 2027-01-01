-- Prevent cart mutations after a live Shop checkout has reserved the stock snapshot.
-- Expired reservations are released before allowing the customer to mutate the cart.

CREATE OR REPLACE FUNCTION beauty.guard_cart_mutation_during_checkout()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog
AS $$
DECLARE
  customer uuid;
  expired_checkout uuid;
BEGIN
  customer := CASE
    WHEN TG_OP='DELETE' THEN OLD.customer_id
    ELSE NEW.customer_id
  END;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('shop-cart:'||customer::text,0)
  );

  FOR expired_checkout IN
    SELECT id
    FROM beauty.shop_checkouts
    WHERE customer_id=customer
      AND status IN('reserved','checkout_created')
      AND expires_at<=now()
    FOR UPDATE
  LOOP
    PERFORM beauty.release_shop_checkout(expired_checkout,NULL,'expired');
  END LOOP;

  IF EXISTS(
    SELECT 1
    FROM beauty.shop_checkouts
    WHERE customer_id=customer
      AND status IN('reserved','checkout_created')
      AND expires_at>now()
  ) THEN
    RAISE EXCEPTION 'CHECKOUT_IN_PROGRESS' USING ERRCODE='22023';
  END IF;

  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;

DROP TRIGGER IF EXISTS guard_cart_mutation_during_checkout ON beauty.cart_items;
CREATE TRIGGER guard_cart_mutation_during_checkout
BEFORE INSERT OR UPDATE OR DELETE ON beauty.cart_items
FOR EACH ROW EXECUTE FUNCTION beauty.guard_cart_mutation_during_checkout();

REVOKE ALL ON FUNCTION beauty.guard_cart_mutation_during_checkout() FROM PUBLIC,anon,authenticated,beauty_app;
