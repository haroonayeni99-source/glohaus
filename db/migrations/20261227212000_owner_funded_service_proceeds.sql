-- An explicitly platform-funded partial remedy does not reduce the immutable
-- provider quote or create a recovery right. Existing complaint holds, complete
-- service evidence, journal identity and ordinary refund restrictions survive.
CREATE FUNCTION beauty.owner_funded_service_refund_releasable(target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT p.status='partially_refunded' AND p.refunded_pence>0 AND p.refunded_pence<p.captured_pence
 AND p.refunded_pence=(SELECT coalesce(sum(r.amount_pence),0) FROM beauty.owner_service_refunds r WHERE r.booking_id=target AND r.status='succeeded')
 AND NOT EXISTS(SELECT 1 FROM beauty.owner_service_refunds r WHERE r.booking_id=target AND r.status<>'succeeded')
 AND NOT EXISTS(SELECT 1 FROM beauty.refund_decisions d WHERE d.booking_id=target AND d.amount_pence>0 AND d.status IN('queued','pending','succeeded'))
 AND NOT beauty.payment_under_review('booking',target)
 FROM beauty.payments p WHERE p.booking_id=target),false)
$$;
REVOKE ALL ON FUNCTION beauty.owner_funded_service_refund_releasable(uuid) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.owner_funded_service_refund_releasable(uuid) TO beauty_financial_worker;
DO $patch$ DECLARE fn text;updated text;name text;BEGIN
 FOREACH name IN ARRAY ARRAY['release_my_mature_booking_proceeds','run_scheduled_maintenance'] LOOP
 SELECT pg_get_functiondef(p.oid) INTO fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='beauty' AND p.proname=name;
 updated:=replace(fn,'AND p.status=''paid''','AND (p.status=''paid'' OR beauty.owner_funded_service_refund_releasable(b.id))');
 updated:=replace(updated,'AND p.refunded_pence=0','AND (p.refunded_pence=0 OR beauty.owner_funded_service_refund_releasable(b.id))');
 IF fn IS NULL OR updated=fn THEN RAISE EXCEPTION 'Expected service refund release predicate missing: %',name; END IF; EXECUTE updated;
 END LOOP;
END $patch$;
