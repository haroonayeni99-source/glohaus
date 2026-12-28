-- Apply the approved confirmed-delivery window prospectively. Existing orders
-- retain their original release policy; no historical financial journal changes.
ALTER TABLE beauty.product_orders ADD COLUMN release_policy text NOT NULL DEFAULT 'legacy_shipping_48h'
 CHECK(release_policy IN('legacy_shipping_48h','confirmed_delivery_48h_v1'));
ALTER TABLE beauty.product_orders ALTER COLUMN release_policy SET DEFAULT 'confirmed_delivery_48h_v1';
ALTER TABLE beauty.shop_checkouts ADD COLUMN release_policy text NOT NULL DEFAULT 'legacy_shipping_48h'
 CHECK(release_policy IN('legacy_shipping_48h','confirmed_delivery_48h_v1'));
ALTER TABLE beauty.shop_checkouts ALTER COLUMN release_policy SET DEFAULT 'confirmed_delivery_48h_v1';
CREATE FUNCTION beauty.preserve_product_release_policy() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.release_policy IS DISTINCT FROM OLD.release_policy THEN
  RAISE EXCEPTION 'IMMUTABLE_RELEASE_POLICY' USING ERRCODE='42501';
 END IF;
 IF TG_OP='INSERT' AND NEW.release_policy<>'confirmed_delivery_48h_v1' AND current_user<>'postgres' AND NOT EXISTS(
 SELECT 1 FROM beauty.shop_checkouts c JOIN beauty.shop_checkout_items i ON i.checkout_id=c.id
 WHERE c.id=NEW.checkout_reference AND c.customer_id=NEW.customer_id AND i.professional_id=NEW.professional_id AND c.release_policy=NEW.release_policy) THEN
  RAISE EXCEPTION 'INVALID_RELEASE_POLICY' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION beauty.preserve_product_release_policy() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER product_release_policy_immutable BEFORE INSERT OR UPDATE OF release_policy ON beauty.product_orders FOR EACH ROW EXECUTE FUNCTION beauty.preserve_product_release_policy();
CREATE TRIGGER checkout_release_policy_immutable BEFORE UPDATE OF release_policy ON beauty.shop_checkouts FOR EACH ROW EXECUTE FUNCTION beauty.preserve_product_release_policy();
CREATE FUNCTION beauty.product_release_eligible(target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT o.release_policy='legacy_shipping_48h' OR
 (o.release_policy='confirmed_delivery_48h_v1' AND o.status='delivered' AND o.delivered_at IS NOT NULL
 AND o.shipped_at IS NOT NULL AND o.delivered_at>=o.shipped_at AND o.delivered_at<=now()-interval '48 hours'
 AND o.tracking_carrier IS NOT NULL AND o.tracking_number IS NOT NULL)
 FROM beauty.product_orders o WHERE o.id=target),false)
$$;
GRANT CREATE ON SCHEMA beauty TO beauty_financial_worker;
ALTER FUNCTION beauty.product_release_eligible(uuid) OWNER TO beauty_financial_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_financial_worker;
REVOKE ALL ON FUNCTION beauty.product_release_eligible(uuid) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.product_release_eligible(uuid) TO beauty_financial_worker,beauty_payment_worker;
DO $patch$
DECLARE fn text; updated text; name text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='beauty' AND p.proname='apply_shop_checkout_payment';
 updated:=replace(fn,'fee_rule_id,platform_fee_pence,professional_proceeds_pence','fee_rule_id,platform_fee_pence,professional_proceeds_pence,release_policy');
 updated:=replace(updated,'checkout_row.fee_rule_id,seller_fee,seller_proceeds','checkout_row.fee_rule_id,seller_fee,seller_proceeds,checkout_row.release_policy');
 IF fn IS NULL OR updated=fn THEN RAISE EXCEPTION 'Checkout release snapshot insertion missing'; END IF;
 EXECUTE updated;
 FOREACH name IN ARRAY ARRAY['release_my_mature_product_proceeds','run_scheduled_maintenance'] LOOP
 SELECT pg_get_functiondef(p.oid) INTO fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='beauty' AND p.proname=name;
 updated:=replace(fn,'AND o.professional_proceeds_pence>0','AND o.professional_proceeds_pence>0 AND beauty.product_release_eligible(o.id)');
 IF fn IS NULL OR updated=fn THEN RAISE EXCEPTION 'Product release predicate missing: %',name; END IF;
 IF name='run_scheduled_maintenance' THEN
  updated:=replace(updated,'SELECT o.id,o.professional_id,o.professional_proceeds_pence,o.shipped_at','SELECT o.id,o.professional_id,o.professional_proceeds_pence,o.shipped_at,o.delivered_at,o.release_policy');
  updated:=replace(updated,'''releasePolicy'',''shipping_confirmation_plus_48h'',','''releasePolicy'',CASE WHEN target_order.release_policy=''confirmed_delivery_48h_v1'' THEN ''confirmed_delivery_plus_48h_v1'' ELSE ''shipping_confirmation_plus_48h'' END,''deliveryConfirmedAt'',target_order.delivered_at,');
 END IF;
 EXECUTE updated;
 END LOOP;
 SELECT pg_get_functiondef('beauty.record_financial_ledger(text,text,text,uuid,uuid,jsonb,jsonb)'::regprocedure) INTO fn;
 updated:=replace(fn,'IF entry_kind=''release'' AND source_type IN(', 'IF entry_kind=''release'' AND source_type=''product_order'' AND NOT beauty.product_release_eligible(source_id) THEN
 RAISE EXCEPTION ''PRODUCT_RELEASE_NOT_READY'' USING ERRCODE=''42501'';
 END IF;
 IF entry_kind=''release'' AND source_type IN(');
 IF updated=fn THEN RAISE EXCEPTION 'Ledger release guard missing'; END IF;
 EXECUTE updated;
END $patch$;
