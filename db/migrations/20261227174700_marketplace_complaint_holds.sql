-- Purchase complaints are bound to authenticated original ownership. Review
-- holds do not manufacture processor disputes, refunds, debt or bank recovery.
CREATE ROLE beauty_complaint_ops NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT beauty_complaint_ops TO postgres;
GRANT USAGE ON SCHEMA beauty TO beauty_complaint_ops;
GRANT EXECUTE ON FUNCTION beauty.auth_id(),beauty.require_owner(),beauty.write_admin_audit(uuid,text,text,uuid,text,uuid,text,jsonb) TO beauty_complaint_ops;
GRANT UPDATE ON beauty.bookings,beauty.payments,beauty.product_orders TO beauty_complaint_ops;
GRANT SELECT ON beauty.user_roles,beauty.users,beauty.professional_profiles,beauty.bookings,beauty.payments,beauty.financial_quotes,beauty.product_orders,beauty.financial_ledger_transactions,beauty.financial_ledger_accounts,beauty.financial_ledger_entries TO beauty_complaint_ops;
CREATE POLICY complaint_lock_bookings ON beauty.bookings FOR UPDATE TO beauty_complaint_ops USING(true) WITH CHECK(false);
CREATE POLICY complaint_lock_payments ON beauty.payments FOR UPDATE TO beauty_complaint_ops USING(true) WITH CHECK(false);
CREATE POLICY complaint_lock_orders ON beauty.product_orders FOR UPDATE TO beauty_complaint_ops USING(true) WITH CHECK(false);
CREATE POLICY complaint_roles ON beauty.user_roles FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_users ON beauty.users FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_profiles ON beauty.professional_profiles FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_bookings ON beauty.bookings FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_payments ON beauty.payments FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_quotes ON beauty.financial_quotes FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_orders ON beauty.product_orders FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_accounts ON beauty.financial_ledger_accounts FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_entries ON beauty.financial_ledger_entries FOR SELECT TO beauty_complaint_ops USING(true);
CREATE POLICY complaint_ledger ON beauty.financial_ledger_transactions FOR SELECT TO beauty_complaint_ops USING(true);
CREATE TABLE beauty.marketplace_payment_holds(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 original_kind text NOT NULL CHECK(original_kind IN('booking','order')),
 original_id uuid NOT NULL,
 customer_id uuid NOT NULL REFERENCES beauty.users(id),
 professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 proceeds_pence integer NOT NULL CHECK(proceeds_pence>=0),
 available_encumbrance_pence integer NOT NULL DEFAULT 0 CHECK(available_encumbrance_pence>=0 AND available_encumbrance_pence<=proceeds_pence),
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now(),
 released_at timestamptz,
 released_by uuid REFERENCES beauty.users(id),
 release_reason text CHECK(length(trim(release_reason)) BETWEEN 10 AND 2000),
 UNIQUE(original_kind,original_id),
 CHECK((released_at IS NULL AND released_by IS NULL AND release_reason IS NULL) OR
 (released_at IS NOT NULL AND released_by IS NOT NULL AND release_reason IS NOT NULL))
);
ALTER TABLE beauty.marketplace_payment_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.marketplace_payment_holds FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.marketplace_payment_holds FROM PUBLIC,anon,authenticated,beauty_app;
GRANT SELECT,INSERT,UPDATE ON beauty.marketplace_payment_holds TO beauty_complaint_ops;
CREATE POLICY complaint_ops ON beauty.marketplace_payment_holds TO beauty_complaint_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.payment_under_review(kind text,target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM beauty.marketplace_payment_holds h WHERE h.original_kind=kind AND h.original_id=target AND h.released_at IS NULL)
$$;
CREATE FUNCTION beauty.professional_review_hold(target uuid) RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(sum(least(h.available_encumbrance_pence,CASE WHEN h.original_kind='booking' THEN
 coalesce((SELECT greatest(0,p.captured_pence-p.refunded_pence) FROM beauty.payments p WHERE p.booking_id=h.original_id),0)
 ELSE coalesce((SELECT CASE WHEN o.status='refunded' THEN 0 ELSE o.total_pence END FROM beauty.product_orders o WHERE o.id=h.original_id),0) END)),0)
 FROM beauty.marketplace_payment_holds h WHERE h.professional_id=target AND h.released_at IS NULL
 AND EXISTS(SELECT 1 FROM beauty.financial_ledger_transactions t WHERE t.kind='release' AND t.reference_id=h.original_id AND t.reference_type=CASE WHEN h.original_kind='booking' THEN 'booking' ELSE 'product_order' END)
$$;
CREATE FUNCTION beauty.open_my_payment_complaint(purchase_kind text,target uuid,explanation text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; pro uuid; buyer uuid; proceeds integer; captured integer; result beauty.marketplace_payment_holds; encumbrance integer:=0; available bigint; released timestamptz;
BEGIN
 SELECT id INTO actor FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active';
 IF actor IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF purchase_kind IS NULL OR purchase_kind NOT IN('booking','order') OR target IS NULL OR explanation IS NULL OR length(trim(explanation)) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF purchase_kind='booking' THEN
 SELECT b.customer_id,b.professional_id,q.professional_proceeds_pence,greatest(0,p.captured_pence-p.refunded_pence)
 INTO buyer,pro,proceeds,captured FROM beauty.bookings b JOIN beauty.payments p ON p.booking_id=b.id JOIN beauty.financial_quotes q ON q.booking_id=b.id
 WHERE b.id=target AND p.status IN('paid','partially_refunded','refund_required');
 ELSE
 SELECT o.customer_id,o.professional_id,o.professional_proceeds_pence,o.total_pence INTO buyer,pro,proceeds,captured FROM beauty.product_orders o
 WHERE o.id=target AND o.status IN('paid','processing','shipped','delivered','refund_pending');
 END IF;
 IF buyer IS DISTINCT FROM actor OR captured IS NULL OR captured<=0 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(pro::text,0));
 IF purchase_kind='booking' THEN
 SELECT b.customer_id,b.professional_id,q.professional_proceeds_pence,greatest(0,p.captured_pence-p.refunded_pence)
 INTO buyer,pro,proceeds,captured FROM beauty.bookings b JOIN beauty.payments p ON p.booking_id=b.id JOIN beauty.financial_quotes q ON q.booking_id=b.id
 WHERE b.id=target AND p.status IN('paid','partially_refunded','refund_required') FOR UPDATE OF b,p;
 ELSE
 SELECT o.customer_id,o.professional_id,o.professional_proceeds_pence,o.total_pence INTO buyer,pro,proceeds,captured FROM beauty.product_orders o
 WHERE o.id=target AND o.status IN('paid','processing','shipped','delivered','refund_pending') FOR UPDATE OF o;
 END IF;
 IF buyer IS DISTINCT FROM actor OR captured IS NULL OR captured<=0 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='42501'; END IF;

 -- Do not turn a complaint into recovery from unrelated future earnings.
 -- Legacy pooled payouts lack source allocation: only encumber proceeds whose
 -- release is still provably unspent at intake. A later withdrawal must not
 -- cause the fixed encumbrance to disappear or be increased.
 SELECT posted_at INTO released FROM beauty.financial_ledger_transactions WHERE beauty.financial_ledger_transactions.kind='release' AND reference_id=target AND reference_type=CASE WHEN purchase_kind='booking' THEN 'booking' ELSE 'product_order' END ORDER BY posted_at LIMIT 1;
 IF released IS NOT NULL AND NOT EXISTS(SELECT 1 FROM beauty.payments p WHERE purchase_kind='booking' AND p.booking_id=target AND p.stripe_transfer_id IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM beauty.product_orders o WHERE purchase_kind='order' AND o.id=target AND o.stripe_transfer_id IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM beauty.financial_ledger_transactions WHERE professional_id=pro AND beauty.financial_ledger_transactions.kind='payout' AND posted_at>=released) THEN
  SELECT greatest(0,coalesce(-sum(e.amount_pence),0)) INTO available FROM beauty.financial_ledger_accounts a LEFT JOIN beauty.financial_ledger_entries e ON e.account_id=a.id WHERE a.professional_id=pro AND a.code='professional_available';
  encumbrance:=least(proceeds,captured,greatest(0,available-beauty.professional_review_hold(pro)))::integer;
 END IF;
 INSERT INTO beauty.marketplace_payment_holds(original_kind,original_id,customer_id,professional_id,proceeds_pence,available_encumbrance_pence,reason)
 VALUES(purchase_kind,target,actor,pro,least(proceeds,captured),encumbrance,trim(explanation)) ON CONFLICT(original_kind,original_id) DO NOTHING;
 SELECT * INTO result FROM beauty.marketplace_payment_holds WHERE original_kind=purchase_kind AND original_id=target;
 RETURN jsonb_build_object('id',result.id,'status',CASE WHEN result.released_at IS NULL THEN 'under_review' ELSE 'released' END);
END $$;
CREATE FUNCTION beauty.payment_complaint_cases(owner_view boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 IF owner_view IS NULL THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF owner_view THEN actor:=beauty.require_owner(); ELSE SELECT id INTO actor FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active'; END IF;
 IF actor IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(item ORDER BY created_at DESC,id DESC) FROM (
 SELECT h.id,h.created_at,jsonb_build_object('id',h.id,'kind',h.original_kind,'originalId',h.original_id,'reason',h.reason,'createdAt',h.created_at,
 'proceedsPence',h.proceeds_pence,'availableHeldPence',h.available_encumbrance_pence,'status',CASE WHEN h.released_at IS NULL THEN 'under_review' ELSE 'released' END,'releasedAt',h.released_at,'releaseReason',h.release_reason) item
 FROM beauty.marketplace_payment_holds h WHERE owner_view OR h.customer_id=actor OR EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=h.professional_id AND p.user_id=actor)
 ORDER BY h.created_at DESC,h.id DESC LIMIT 100) scoped),'[]'::jsonb);
END $$;
CREATE FUNCTION beauty.owner_release_payment_hold(target uuid,explanation text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner(); hold beauty.marketplace_payment_holds;
BEGIN
 IF explanation IS NULL OR length(trim(explanation)) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 SELECT * INTO hold FROM beauty.marketplace_payment_holds WHERE id=target;
 IF hold.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(hold.professional_id::text,0));
 SELECT * INTO hold FROM beauty.marketplace_payment_holds WHERE id=target FOR UPDATE;
 IF hold.released_at IS NOT NULL THEN RETURN; END IF;
 UPDATE beauty.marketplace_payment_holds SET released_at=now(),released_by=actor,release_reason=trim(explanation) WHERE id=target;
 PERFORM beauty.write_admin_audit(actor,'owner','payment_hold.released',hold.customer_id,hold.original_kind,hold.original_id,trim(explanation),jsonb_build_object('caseId',hold.id,'proceedsPence',hold.proceeds_pence));
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_complaint_ops;
ALTER FUNCTION beauty.payment_under_review(text,uuid) OWNER TO beauty_complaint_ops;
ALTER FUNCTION beauty.professional_review_hold(uuid) OWNER TO beauty_complaint_ops;
ALTER FUNCTION beauty.open_my_payment_complaint(text,uuid,text) OWNER TO beauty_complaint_ops;
ALTER FUNCTION beauty.payment_complaint_cases(boolean) OWNER TO beauty_complaint_ops;
ALTER FUNCTION beauty.owner_release_payment_hold(uuid,text) OWNER TO beauty_complaint_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_complaint_ops;
REVOKE ALL ON FUNCTION beauty.payment_under_review(text,uuid),beauty.professional_review_hold(uuid),beauty.open_my_payment_complaint(text,uuid,text),beauty.payment_complaint_cases(boolean),beauty.owner_release_payment_hold(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.payment_under_review(text,uuid),beauty.professional_review_hold(uuid) TO beauty_financial_worker,beauty_payment_worker,beauty_admin_ops;
GRANT EXECUTE ON FUNCTION beauty.open_my_payment_complaint(text,uuid,text),beauty.payment_complaint_cases(boolean),beauty.owner_release_payment_hold(uuid,text) TO beauty_app;
-- Retain existing timing, original refund/dispute and identity restrictions.
DO $patch$
DECLARE fn text; next_fn text; name text;
BEGIN
 FOREACH name IN ARRAY ARRAY['release_my_mature_booking_proceeds','release_my_mature_product_proceeds','run_scheduled_maintenance'] LOOP
 SELECT pg_get_functiondef(p.oid) INTO fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='beauty' AND p.proname=name;
 next_fn:=replace(fn,'AND q.professional_proceeds_pence>0','AND q.professional_proceeds_pence>0 AND NOT beauty.payment_under_review(''booking'',b.id)');
 next_fn:=replace(next_fn,'AND o.professional_proceeds_pence>0','AND o.professional_proceeds_pence>0 AND NOT beauty.payment_under_review(''order'',o.id)');
 IF fn IS NULL OR next_fn=fn THEN RAISE EXCEPTION 'Expected release predicate missing: %',name; END IF;
 EXECUTE next_fn;
 END LOOP;
 SELECT pg_get_functiondef('beauty.request_my_payout(text,integer)'::regprocedure) INTO fn;
 next_fn:=replace(fn,'IF amount_pence>available THEN','IF amount_pence>greatest(0,available-beauty.professional_review_hold(target_professional)) THEN');
 IF next_fn=fn THEN RAISE EXCEPTION 'Expected payout balance predicate missing'; END IF;
 EXECUTE next_fn;
 SELECT pg_get_functiondef('beauty.my_wallet_overview()'::regprocedure) INTO fn;
 next_fn:=replace(fn,'''pendingPence'',','''reviewHoldPence'',beauty.professional_review_hold(target),''pendingPence'',');
 IF next_fn=fn THEN RAISE EXCEPTION 'Expected wallet predicate missing'; END IF;
 EXECUTE next_fn;
 -- Defense in depth for alternate callers; serialize with complaint and payout.
 SELECT pg_get_functiondef('beauty.record_financial_ledger(text,text,text,uuid,uuid,jsonb,jsonb)'::regprocedure) INTO fn;
 next_fn:=replace(fn,'BEGIN', 'BEGIN
 IF entry_kind=''release'' AND source_type IN(''booking'',''product_order'') THEN
 PERFORM pg_advisory_xact_lock(hashtextextended(target_professional::text,0));
 IF beauty.payment_under_review(CASE WHEN source_type=''booking'' THEN ''booking'' ELSE ''order'' END,source_id) THEN
 RAISE EXCEPTION ''PAYMENT_UNDER_REVIEW'' USING ERRCODE=''42501'';
 END IF;
 END IF;');
 IF next_fn=fn THEN RAISE EXCEPTION 'Expected ledger body missing'; END IF;
 EXECUTE next_fn;
END $patch$;
