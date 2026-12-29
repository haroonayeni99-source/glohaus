-- Private paid-buyer delivery; no public object URL, commercial rate or live
-- payment activation. Existing physical orders remain unchanged.
CREATE ROLE beauty_digital_ops NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT beauty_digital_ops TO postgres;
GRANT USAGE ON SCHEMA beauty TO beauty_digital_ops;
GRANT EXECUTE ON FUNCTION beauty.auth_id() TO beauty_digital_ops;
ALTER TABLE beauty.products ADD COLUMN fulfilment_kind text NOT NULL DEFAULT 'physical' CHECK(fulfilment_kind IN('physical','digital'));
ALTER TABLE beauty.shop_checkouts ADD COLUMN fulfilment_kind text NOT NULL DEFAULT 'physical' CHECK(fulfilment_kind IN('physical','digital'));
ALTER TABLE beauty.product_orders ADD COLUMN fulfilment_kind text NOT NULL DEFAULT 'physical' CHECK(fulfilment_kind IN('physical','digital')),
 ADD COLUMN digital_verified_access_at timestamptz;
ALTER TABLE beauty.product_orders DROP CONSTRAINT product_orders_release_policy_check;
ALTER TABLE beauty.product_orders ADD CHECK(release_policy IN('legacy_shipping_48h','confirmed_delivery_48h_v1','verified_access_24h_v1'));
ALTER TABLE beauty.shop_checkouts DROP CONSTRAINT shop_checkouts_release_policy_check;
ALTER TABLE beauty.shop_checkouts ADD CHECK(release_policy IN('legacy_shipping_48h','confirmed_delivery_48h_v1','verified_access_24h_v1'));
ALTER TABLE beauty.product_orders ALTER COLUMN address_line1 DROP NOT NULL,ALTER COLUMN city DROP NOT NULL,ALTER COLUMN postcode DROP NOT NULL,ALTER COLUMN country_code DROP NOT NULL;
ALTER TABLE beauty.product_orders ADD CHECK(fulfilment_kind='digital' OR (address_line1 IS NOT NULL AND city IS NOT NULL AND postcode IS NOT NULL AND country_code IS NOT NULL));
CREATE TABLE beauty.digital_product_files(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES beauty.products(id),
 professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 pathname text NOT NULL UNIQUE CHECK(pathname ~ '^digital-products/[a-f0-9-]{36}/[a-f0-9-]{36}\.pdf$'),
 filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 100),
 size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 5 AND 5242880),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,product_id)
);
ALTER TABLE beauty.products ADD COLUMN digital_file_id uuid REFERENCES beauty.digital_product_files(id);
ALTER TABLE beauty.shop_checkout_items ADD COLUMN digital_file_id uuid REFERENCES beauty.digital_product_files(id);
ALTER TABLE beauty.product_order_items ADD COLUMN digital_file_id uuid REFERENCES beauty.digital_product_files(id),ADD COLUMN first_access_at timestamptz;
ALTER TABLE beauty.digital_product_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.digital_product_files FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.digital_product_files FROM PUBLIC,anon,authenticated,beauty_app;
GRANT SELECT,INSERT ON beauty.digital_product_files TO beauty_digital_ops;
CREATE POLICY digital_files_operator ON beauty.digital_product_files TO beauty_digital_ops USING(true) WITH CHECK(true);
GRANT SELECT ON beauty.users,beauty.professional_profiles,beauty.products,beauty.cart_items,beauty.shop_checkouts,beauty.shop_checkout_items,beauty.product_orders,beauty.product_order_items TO beauty_digital_ops;
GRANT UPDATE ON beauty.products,beauty.product_orders,beauty.product_order_items TO beauty_digital_ops;
CREATE POLICY digital_users ON beauty.users FOR SELECT TO beauty_digital_ops USING(true);
CREATE POLICY digital_profiles ON beauty.professional_profiles FOR SELECT TO beauty_digital_ops USING(true);
CREATE POLICY digital_products ON beauty.products TO beauty_digital_ops USING(true) WITH CHECK(true);
CREATE POLICY digital_carts ON beauty.cart_items FOR SELECT TO beauty_digital_ops USING(true);
CREATE POLICY digital_checkouts ON beauty.shop_checkouts FOR SELECT TO beauty_digital_ops USING(true);
CREATE POLICY digital_checkout_items ON beauty.shop_checkout_items FOR SELECT TO beauty_digital_ops USING(true);
CREATE POLICY digital_orders ON beauty.product_orders TO beauty_digital_ops USING(true) WITH CHECK(true);
CREATE POLICY digital_order_items ON beauty.product_order_items TO beauty_digital_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.my_digital_product_configuration() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'status',p.publication_status,'kind',p.fulfilment_kind,'filename',f.filename) ORDER BY p.created_at DESC),'[]'::jsonb)
 FROM beauty.products p JOIN beauty.professional_profiles pro ON pro.id=p.professional_id JOIN beauty.users u ON u.id=pro.user_id
 LEFT JOIN beauty.digital_product_files f ON f.id=p.digital_file_id WHERE u.auth_id=beauty.auth_id() AND u.status='active'
$$;
CREATE FUNCTION beauty.attach_my_digital_product(target uuid,path text,label text,bytes integer) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; result uuid;
BEGIN
 SELECT p.professional_id INTO pro FROM beauty.products p JOIN beauty.professional_profiles profile ON profile.id=p.professional_id JOIN beauty.users u ON u.id=profile.user_id
 WHERE p.id=target AND u.auth_id=beauty.auth_id() AND u.status='active' AND p.publication_status='draft' FOR UPDATE OF p;
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF path IS NULL OR path !~ ('^digital-products/'||target::text||'/[a-f0-9-]{36}\.pdf$') OR label IS NULL OR length(label) NOT BETWEEN 1 AND 100 OR bytes IS NULL OR bytes NOT BETWEEN 5 AND 5242880 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.digital_product_files(product_id,professional_id,pathname,filename,size_bytes) VALUES(target,pro,path,label,bytes) RETURNING id INTO result;
 UPDATE beauty.products SET fulfilment_kind='digital',digital_file_id=result,updated_at=now() WHERE id=target;
 RETURN result;
END $$;
CREATE FUNCTION beauty.digital_checkout_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE kinds integer; kind text;
BEGIN
 SELECT count(DISTINCT p.fulfilment_kind),min(p.fulfilment_kind) INTO kinds,kind FROM beauty.cart_items c JOIN beauty.products p ON p.id=c.product_id WHERE c.customer_id=NEW.customer_id;
 IF kinds>1 THEN RAISE EXCEPTION 'SEPARATE_DIGITAL_CART_REQUIRED' USING ERRCODE='22023'; END IF;
 IF kind='digital' THEN
 IF EXISTS(SELECT 1 FROM beauty.cart_items c JOIN beauty.products p ON p.id=c.product_id WHERE c.customer_id=NEW.customer_id AND p.digital_file_id IS NULL) THEN RAISE EXCEPTION 'DIGITAL_FILE_REQUIRED' USING ERRCODE='22023'; END IF;
 NEW.fulfilment_kind:='digital'; NEW.release_policy:='verified_access_24h_v1';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER digital_checkout_snapshot BEFORE INSERT ON beauty.shop_checkouts FOR EACH ROW EXECUTE FUNCTION beauty.digital_checkout_snapshot();
CREATE FUNCTION beauty.digital_item_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_TABLE_NAME='shop_checkout_items' THEN
 SELECT p.digital_file_id INTO NEW.digital_file_id FROM beauty.products p JOIN beauty.shop_checkouts c ON c.id=NEW.checkout_id WHERE p.id=NEW.product_id AND p.professional_id=NEW.professional_id AND c.fulfilment_kind='digital';
 ELSE
 SELECT i.digital_file_id INTO NEW.digital_file_id FROM beauty.shop_checkout_items i JOIN beauty.product_orders o ON o.checkout_reference=i.checkout_id WHERE o.id=NEW.order_id AND i.product_id=NEW.product_id AND i.professional_id=o.professional_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER digital_checkout_item_snapshot BEFORE INSERT ON beauty.shop_checkout_items FOR EACH ROW EXECUTE FUNCTION beauty.digital_item_snapshot();
CREATE TRIGGER digital_order_item_snapshot BEFORE INSERT ON beauty.product_order_items FOR EACH ROW EXECUTE FUNCTION beauty.digital_item_snapshot();
CREATE FUNCTION beauty.digital_order_snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='INSERT' THEN
 SELECT c.fulfilment_kind INTO NEW.fulfilment_kind FROM beauty.shop_checkouts c WHERE c.id=NEW.checkout_reference AND c.customer_id=NEW.customer_id;
 NEW.fulfilment_kind:=coalesce(NEW.fulfilment_kind,'physical');
 ELSE
 IF NEW.fulfilment_kind IS DISTINCT FROM OLD.fulfilment_kind OR NEW.digital_verified_access_at IS DISTINCT FROM OLD.digital_verified_access_at AND current_user<>'beauty_digital_ops' THEN RAISE EXCEPTION 'IMMUTABLE_DIGITAL_DELIVERY' USING ERRCODE='42501'; END IF;
 IF NEW.fulfilment_kind='digital' AND (NEW.status='shipped' OR NEW.tracking_carrier IS NOT NULL OR NEW.tracking_number IS NOT NULL) THEN RAISE EXCEPTION 'DIGITAL_FULFILMENT_REQUIRED' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN NEW;
END $$;
-- Invoker rights are intentional: only the private delivery function may set access.
CREATE TRIGGER digital_order_snapshot BEFORE INSERT OR UPDATE ON beauty.product_orders FOR EACH ROW EXECUTE FUNCTION beauty.digital_order_snapshot();
CREATE FUNCTION beauty.my_digital_deliveries() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'orderId',o.id,'name',i.product_name,'filename',f.filename,'accessedAt',i.first_access_at) ORDER BY o.created_at DESC),'[]'::jsonb)
 FROM beauty.product_order_items i JOIN beauty.product_orders o ON o.id=i.order_id JOIN beauty.users u ON u.id=o.customer_id JOIN beauty.digital_product_files f ON f.id=i.digital_file_id
 WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND o.fulfilment_kind='digital' AND o.status IN('paid','processing','delivered')
$$;
CREATE FUNCTION beauty.my_digital_delivery(target uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('fileId',f.id,'path',f.pathname,'filename',f.filename,'customerId',o.customer_id)
 FROM beauty.product_order_items i JOIN beauty.product_orders o ON o.id=i.order_id JOIN beauty.users u ON u.id=o.customer_id JOIN beauty.digital_product_files f ON f.id=i.digital_file_id AND f.product_id=i.product_id
 WHERE i.id=target AND u.auth_id=beauty.auth_id() AND u.status='active' AND o.fulfilment_kind='digital' AND o.status IN('paid','processing','delivered')
$$;
CREATE FUNCTION beauty.record_digital_delivery(target uuid,buyer uuid,file_ref uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE original beauty.product_orders; item beauty.product_order_items; anchor timestamptz;
BEGIN
 SELECT * INTO item FROM beauty.product_order_items WHERE id=target;
 SELECT * INTO original FROM beauty.product_orders WHERE id=item.order_id FOR UPDATE;
 IF item.id IS NULL OR original.customer_id IS DISTINCT FROM buyer OR item.digital_file_id IS DISTINCT FROM file_ref OR original.fulfilment_kind<>'digital' OR original.status NOT IN('paid','processing','delivered') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 UPDATE beauty.product_order_items SET first_access_at=coalesce(first_access_at,now()) WHERE id=target;
 IF NOT EXISTS(SELECT 1 FROM beauty.product_order_items WHERE order_id=original.id AND first_access_at IS NULL) THEN
 SELECT max(first_access_at) INTO anchor FROM beauty.product_order_items WHERE order_id=original.id;
 UPDATE beauty.product_orders SET digital_verified_access_at=coalesce(digital_verified_access_at,anchor),delivered_at=coalesce(delivered_at,anchor),status='delivered',updated_at=now() WHERE id=original.id;
 END IF;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_digital_ops;
DO $$ DECLARE fn text; BEGIN FOREACH fn IN ARRAY ARRAY['my_digital_product_configuration()','attach_my_digital_product(uuid,text,text,integer)','digital_checkout_snapshot()','digital_item_snapshot()','my_digital_deliveries()','my_digital_delivery(uuid)','record_digital_delivery(uuid,uuid,uuid)'] LOOP
 EXECUTE 'ALTER FUNCTION beauty.'||fn||' OWNER TO beauty_digital_ops'; EXECUTE 'REVOKE ALL ON FUNCTION beauty.'||fn||' FROM PUBLIC,anon,authenticated,beauty_app'; END LOOP; END $$;
REVOKE CREATE ON SCHEMA beauty FROM beauty_digital_ops;
REVOKE ALL ON FUNCTION beauty.digital_order_snapshot() FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.my_digital_product_configuration(),beauty.attach_my_digital_product(uuid,text,text,integer),beauty.my_digital_deliveries(),beauty.my_digital_delivery(uuid) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.record_digital_delivery(uuid,uuid,uuid) TO beauty_payment_worker;
ALTER TABLE beauty.products ADD CONSTRAINT digital_product_file_binding FOREIGN KEY(digital_file_id,id) REFERENCES beauty.digital_product_files(id,product_id),ADD CHECK(fulfilment_kind<>'digital' OR digital_file_id IS NOT NULL);
ALTER TABLE beauty.shop_checkout_items ADD CONSTRAINT digital_checkout_file_binding FOREIGN KEY(digital_file_id,product_id) REFERENCES beauty.digital_product_files(id,product_id);
ALTER TABLE beauty.product_order_items ADD CONSTRAINT digital_order_file_binding FOREIGN KEY(digital_file_id,product_id) REFERENCES beauty.digital_product_files(id,product_id);
-- Preserve the actual seller/customer and immutable quote snapshot contracts.
DO $patch$
DECLARE fn text; updated text;
BEGIN
 SELECT pg_get_functiondef('beauty.shop_checkout_payload(uuid)'::regprocedure) INTO fn;
 updated:=replace(fn,'''stripeSessionId'',','''fulfilmentKind'',c.fulfilment_kind,''stripeSessionId'',');
 IF updated=fn THEN RAISE EXCEPTION 'Checkout payload insertion missing'; END IF; EXECUTE updated;
 SELECT pg_get_functiondef(p.oid) INTO fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='beauty' AND p.proname='apply_shop_checkout_payment';
 updated:=replace(fn,'IF ship_name IS NULL OR ship_line1 IS NULL OR ship_city IS NULL','IF checkout_row.fulfilment_kind<>''digital'' AND (ship_name IS NULL OR ship_line1 IS NULL OR ship_city IS NULL');
 updated:=replace(updated,'OR ship_postcode IS NULL OR ship_country<>''GB'' THEN','OR ship_postcode IS NULL OR ship_country<>''GB'') THEN');
 updated:=replace(updated,'FOR seller IN','IF checkout_row.fulfilment_kind=''digital'' THEN
 SELECT display_name INTO ship_name FROM beauty.users WHERE id=checkout_row.customer_id;
 ship_line1:=NULL; ship_line2:=NULL; ship_city:=NULL; ship_postcode:=NULL; ship_country:=NULL;
 END IF;
 FOR seller IN');
 IF updated=fn THEN RAISE EXCEPTION 'Digital shipping branch missing'; END IF; EXECUTE updated;
 SELECT pg_get_functiondef('beauty.release_my_mature_product_proceeds()'::regprocedure) INTO fn;
 updated:=replace(fn,'AND o.delivered_at<=now()-interval ''48 hours''','AND (o.fulfilment_kind=''digital'' OR o.delivered_at<=now()-interval ''48 hours'')');
 IF updated=fn THEN RAISE EXCEPTION 'Wallet delivery predicate missing'; END IF; EXECUTE updated;
 SELECT pg_get_functiondef('beauty.run_scheduled_maintenance()'::regprocedure) INTO fn;
 updated:=replace(fn,'AND o.shipped_at IS NOT NULL','AND (o.fulfilment_kind=''digital'' OR o.shipped_at IS NOT NULL)');
 updated:=replace(updated,'AND o.shipped_at<=now()-interval ''48 hours''','AND (o.fulfilment_kind=''digital'' OR o.shipped_at<=now()-interval ''48 hours'')');
 updated:=replace(updated,'CASE WHEN target_order.release_policy=''confirmed_delivery_48h_v1''','CASE WHEN target_order.release_policy=''verified_access_24h_v1'' THEN ''verified_access_plus_24h_v1'' WHEN target_order.release_policy=''confirmed_delivery_48h_v1''');
 IF updated=fn THEN RAISE EXCEPTION 'Scheduled digital predicate missing'; END IF; EXECUTE updated;
END $patch$;
CREATE OR REPLACE FUNCTION beauty.product_release_eligible(target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT o.release_policy='legacy_shipping_48h' OR
 (o.release_policy='confirmed_delivery_48h_v1' AND o.fulfilment_kind='physical' AND o.status='delivered' AND o.delivered_at IS NOT NULL
 AND o.shipped_at IS NOT NULL AND o.delivered_at>=o.shipped_at AND o.delivered_at<=now()-interval '48 hours'
 AND o.tracking_carrier IS NOT NULL AND o.tracking_number IS NOT NULL) OR
 (o.release_policy='verified_access_24h_v1' AND o.fulfilment_kind='digital' AND o.status='delivered' AND o.digital_verified_access_at IS NOT NULL
 AND o.digital_verified_access_at<=now()-interval '24 hours')
 FROM beauty.product_orders o WHERE o.id=target),false)
$$;

-- Digital delivery has private access evidence, never fabricated carrier data.
ALTER TABLE beauty.product_orders DROP CONSTRAINT product_orders_tracking_required_when_shipped;
ALTER TABLE beauty.product_orders ADD CONSTRAINT product_orders_tracking_required_when_shipped CHECK(
 (fulfilment_kind='digital' AND status<>'shipped') OR status NOT IN('shipped','delivered') OR
 (length(trim(coalesce(tracking_carrier,'')))>=2 AND length(trim(coalesce(tracking_number,'')))>=3));
