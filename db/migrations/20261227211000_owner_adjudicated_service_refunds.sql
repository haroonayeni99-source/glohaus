-- Explicit Owner adjudication, not automatic post-shipment return eligibility.
-- Platform-funded customer refunds create no new provider debt/recovery right.
CREATE TABLE beauty.owner_service_refunds(
 id uuid PRIMARY KEY, booking_id uuid NOT NULL REFERENCES beauty.bookings(id),case_id uuid NOT NULL REFERENCES beauty.marketplace_payment_holds(id),
 actor_id uuid NOT NULL REFERENCES beauty.users(id),amount_pence integer NOT NULL CHECK(amount_pence>0),reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 500),
 approved_at timestamptz NOT NULL DEFAULT now(),status text NOT NULL DEFAULT 'queued' CHECK(status IN('queued','pending','succeeded','failed')),stripe_refund_id text UNIQUE
);
ALTER TABLE beauty.owner_service_refunds ENABLE ROW LEVEL SECURITY;ALTER TABLE beauty.owner_service_refunds FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.owner_service_refunds FROM PUBLIC,anon,authenticated,beauty_app;
GRANT SELECT,INSERT,UPDATE ON beauty.owner_service_refunds TO beauty_admin_ops,beauty_payment_worker;
CREATE POLICY adjudicated_owner ON beauty.owner_service_refunds TO beauty_admin_ops USING(true) WITH CHECK(true);
CREATE POLICY adjudicated_worker ON beauty.owner_service_refunds TO beauty_payment_worker USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.owner_adjudicate_service_refund(request_key uuid,target uuid,evidence uuid,amount integer,explanation text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner(); o beauty.bookings; d beauty.owner_service_refunds; spent bigint; source uuid; payment beauty.payments;
BEGIN
 IF request_key IS NULL OR amount IS NULL OR amount<=0 OR explanation IS NULL OR length(trim(explanation)) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT * INTO o FROM beauty.bookings WHERE id=target FOR UPDATE;
 SELECT * INTO payment FROM beauty.payments WHERE booking_id=target FOR UPDATE;
 IF o.id IS NULL OR NOT EXISTS(SELECT 1 FROM beauty.marketplace_payment_holds h WHERE h.id=evidence AND h.original_kind='booking' AND h.original_id=o.id AND h.customer_id=o.customer_id) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO d FROM beauty.owner_service_refunds WHERE id=request_key;
 IF d.id IS NOT NULL THEN
 IF d.booking_id<>target OR d.case_id<>evidence OR d.amount_pence<>amount OR d.actor_id<>actor THEN RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='22023'; END IF;
 ELSE
 SELECT coalesce(sum(amount_pence),0) INTO spent FROM beauty.owner_service_refunds WHERE booking_id=target AND status<> 'succeeded';
 spent:=spent+coalesce((SELECT sum(amount_pence) FROM beauty.refund_decisions WHERE booking_id=target AND status IN('queued','pending')),0)+payment.refunded_pence;
 IF payment.booking_id IS NULL OR payment.captured_pence<=0 OR payment.stripe_payment_intent_id IS NULL OR amount>payment.captured_pence-spent THEN RAISE EXCEPTION 'REFUND_EXCEEDS_CAPTURE' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.refund_authority_sources(kind,original_id,captured_pence,prior_refunded_pence,provider_recoverable_pence) VALUES('booking',o.id,payment.captured_pence,0,0) ON CONFLICT(kind,original_id) DO NOTHING;
 SELECT id INTO source FROM beauty.refund_authority_sources WHERE kind='booking' AND original_id=o.id;
 PERFORM beauty.reserve_refund_authority(request_key,source,amount,explanation);
 INSERT INTO beauty.owner_service_refunds(id,booking_id,case_id,actor_id,amount_pence,reason) VALUES(request_key,target,evidence,actor,amount,trim(explanation)) RETURNING * INTO d;
 PERFORM beauty.write_admin_audit(actor,'owner','service_refund.adjudicated',o.customer_id,'booking',o.id,explanation,jsonb_build_object('requestId',d.id,'caseId',evidence,'amountPence',amount,'funding','platform_operating_capital'));
 END IF;
 IF d.status='queued' AND d.approved_at<=now()-interval '23 hours' THEN RAISE EXCEPTION 'REFUND_RECONCILIATION_REQUIRED' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('id',d.id,'intent',payment.stripe_payment_intent_id,'amount',d.amount_pence,'approvedAt',d.approved_at,'transferId',NULL,'recoveryPence',0,'needsRecovery',false,'status',d.status,'stripeRefundId',d.stripe_refund_id);
END $$;
CREATE FUNCTION beauty.record_owner_service_refund(target uuid,ref text,intent text,amount integer,result text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d beauty.owner_service_refunds;o beauty.bookings; payment beauty.payments;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT * INTO d FROM beauty.owner_service_refunds WHERE id=target FOR UPDATE;
 SELECT * INTO o FROM beauty.bookings WHERE id=d.booking_id FOR UPDATE;
 SELECT * INTO payment FROM beauty.payments WHERE booking_id=d.booking_id FOR UPDATE;
 IF d.id IS NULL OR ref NOT LIKE 're_%' OR ref IS NULL OR intent IS DISTINCT FROM payment.stripe_payment_intent_id OR amount IS DISTINCT FROM d.amount_pence OR result IS NULL OR result NOT IN('pending','succeeded','failed') OR (d.stripe_refund_id IS NOT NULL AND d.stripe_refund_id<>ref) THEN RAISE EXCEPTION 'REFUND_MISMATCH' USING ERRCODE='22023'; END IF;
 IF d.status='succeeded' THEN RETURN; END IF;
 UPDATE beauty.owner_service_refunds SET status=result,stripe_refund_id=ref WHERE id=target;
 IF result='succeeded' THEN
 PERFORM beauty.record_financial_ledger('owner-service-refund:'||d.id,'refund','booking',o.id,o.professional_id,jsonb_build_object('ownerAdjudication',d.id,'caseId',d.case_id,'funding','platform_operating_capital','providerRecovery','not_authorised'),jsonb_build_array(jsonb_build_object('accountCode','provider_clearing','amountPence',-amount),jsonb_build_object('accountCode','platform_adjustment','amountPence',amount)));
 UPDATE beauty.payments SET refunded_pence=refunded_pence+amount,status=CASE WHEN refunded_pence+amount=captured_pence THEN 'refunded' ELSE 'partially_refunded' END,updated_at=now() WHERE booking_id=o.id;
 END IF;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_adjudicate_service_refund(uuid,uuid,uuid,integer,text) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_adjudicate_service_refund(uuid,uuid,uuid,integer,text),beauty.record_owner_service_refund(uuid,text,text,integer,text) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.owner_adjudicate_service_refund(uuid,uuid,uuid,integer,text) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.record_owner_service_refund(uuid,text,text,integer,text) TO beauty_payment_worker;
GRANT SELECT ON beauty.marketplace_payment_holds TO beauty_admin_ops;


GRANT SELECT,UPDATE(id) ON beauty.bookings TO beauty_admin_ops;
CREATE POLICY adjudicated_service_original ON beauty.bookings FOR SELECT TO beauty_admin_ops USING(true);
CREATE POLICY adjudicated_service_lock ON beauty.bookings FOR UPDATE TO beauty_admin_ops USING(true) WITH CHECK(false);
GRANT SELECT,UPDATE(booking_id) ON beauty.payments TO beauty_admin_ops;
CREATE POLICY adjudicated_service_payment ON beauty.payments FOR SELECT TO beauty_admin_ops USING(true);
CREATE POLICY adjudicated_service_payment_lock ON beauty.payments FOR UPDATE TO beauty_admin_ops USING(true) WITH CHECK(false);
GRANT SELECT ON beauty.refund_decisions TO beauty_admin_ops;
CREATE POLICY adjudicated_service_existing ON beauty.refund_decisions FOR SELECT TO beauty_admin_ops USING(true);
CREATE FUNCTION beauty.guard_service_refund_capture() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE payment beauty.payments; reserved bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT * INTO payment FROM beauty.payments WHERE booking_id=NEW.booking_id FOR UPDATE;
 SELECT coalesce(sum(amount_pence),0) INTO reserved FROM beauty.owner_service_refunds WHERE booking_id=NEW.booking_id AND status<>'succeeded';
 reserved:=reserved+coalesce((SELECT sum(amount_pence) FROM beauty.refund_decisions WHERE booking_id=NEW.booking_id AND status IN('queued','pending')),0);
 IF payment.booking_id IS NULL OR NEW.amount_pence>payment.captured_pence-payment.refunded_pence-reserved THEN RAISE EXCEPTION 'REFUND_EXCEEDS_CAPTURE' USING ERRCODE='22023'; END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION beauty.guard_service_refund_capture() FROM PUBLIC,anon,authenticated,beauty_app;
CREATE TRIGGER adjudicated_service_capture BEFORE INSERT ON beauty.owner_service_refunds FOR EACH ROW EXECUTE FUNCTION beauty.guard_service_refund_capture();
CREATE TRIGGER ordinary_service_capture BEFORE INSERT ON beauty.refund_decisions FOR EACH ROW EXECUTE FUNCTION beauty.guard_service_refund_capture();
