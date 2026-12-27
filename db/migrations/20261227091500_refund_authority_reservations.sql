-- Authority reservations only: does not execute refunds or activate payments.
-- Production adapters must register and reconcile original payment records;
-- dispute IDs must never be registered as separate original transactions.
CREATE TABLE beauty.refund_authority_limits(id boolean PRIMARY KEY DEFAULT true CHECK(id),transaction_pence integer NOT NULL CHECK(transaction_pence>=0),admin_day_pence integer NOT NULL CHECK(admin_day_pence>=0));
INSERT INTO beauty.refund_authority_limits VALUES(true,5000,15000);
CREATE TABLE beauty.refund_authority_sources(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN('booking','order','academy_booking')),
 original_id uuid NOT NULL,captured_pence bigint NOT NULL CHECK(captured_pence>=0),
 prior_refunded_pence bigint NOT NULL DEFAULT 0 CHECK(prior_refunded_pence>=0 AND prior_refunded_pence<=captured_pence),
 provider_recoverable_pence bigint NOT NULL CHECK(provider_recoverable_pence>=0),UNIQUE(kind,original_id)
);
CREATE TABLE beauty.refund_authority_reservations(
 request_id uuid PRIMARY KEY,source_id uuid NOT NULL REFERENCES beauty.refund_authority_sources(id),
 actor_id uuid NOT NULL REFERENCES beauty.users(id),owner_override boolean NOT NULL,
 amount_pence bigint NOT NULL CHECK(amount_pence>0),explanation text,authorised_at timestamptz NOT NULL DEFAULT now(),
 uk_day date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/London')::date
);
DO $$ DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['refund_authority_limits','refund_authority_sources','refund_authority_reservations'] LOOP
 EXECUTE format('ALTER TABLE beauty.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('ALTER TABLE beauty.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON beauty.%I FROM PUBLIC,anon,authenticated,beauty_app',t);
 EXECUTE format('GRANT SELECT,INSERT ON beauty.%I TO beauty_admin_ops',t);
 EXECUTE format('CREATE POLICY refund_authority_ops ON beauty.%I TO beauty_admin_ops USING(true) WITH CHECK(true)',t);
END LOOP;END $$;
GRANT UPDATE ON beauty.refund_authority_limits TO beauty_admin_ops;
GRANT UPDATE(id) ON beauty.refund_authority_sources TO beauty_admin_ops;
CREATE FUNCTION beauty.owner_refund_authority_limits(transaction_limit integer,day_limit integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner();old_value jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT to_jsonb(l) INTO old_value FROM beauty.refund_authority_limits l WHERE id FOR UPDATE;
 UPDATE beauty.refund_authority_limits SET transaction_pence=transaction_limit,admin_day_pence=day_limit WHERE id;
 INSERT INTO beauty.delegated_admin_audit(actor_id,action,target_id,previous,current_value) VALUES(actor,'refund_limits',actor,old_value,jsonb_build_object('transactionPence',transaction_limit,'adminDayPence',day_limit));
END $$;
CREATE FUNCTION beauty.reserve_refund_authority(request uuid,source uuid,amount bigint,why text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('refunds.authorise',why,true);is_owner boolean;payment beauty.refund_authority_sources;limits beauty.refund_authority_limits;
 existing beauty.refund_authority_reservations;reserved bigint;admin_total bigint;daily_total bigint;day date:=(now() AT TIME ZONE 'Europe/London')::date;
BEGIN
 -- One serial authority lock protects cross-admin, cross-source daily sums,
 -- replay and limit changes. Real settlement adapters must share this boundary.
 PERFORM pg_advisory_xact_lock(hashtextextended('refund-authority',0));
 SELECT * INTO existing FROM beauty.refund_authority_reservations WHERE request_id=request;
 IF FOUND THEN
  IF existing.actor_id<>actor OR existing.source_id<>source OR existing.amount_pence<>amount THEN RAISE EXCEPTION 'REQUEST_CONFLICT' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('requestId',request,'reserved',true,'replayed',true);
 END IF;
 SELECT * INTO payment FROM beauty.refund_authority_sources WHERE id=source FOR UPDATE;
 IF NOT FOUND OR amount IS NULL OR amount<=0 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 SELECT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner') INTO is_owner;
 SELECT * INTO limits FROM beauty.refund_authority_limits WHERE id;
 SELECT coalesce(sum(amount_pence),0),coalesce(sum(amount_pence) FILTER(WHERE NOT owner_override),0) INTO reserved,admin_total FROM beauty.refund_authority_reservations WHERE source_id=source;
 SELECT coalesce(sum(amount_pence),0) INTO daily_total FROM beauty.refund_authority_reservations WHERE actor_id=actor AND uk_day=day AND NOT owner_override;
 IF amount>payment.captured_pence-payment.prior_refunded_pence-reserved THEN RAISE EXCEPTION 'REFUND_EXCEEDS_ELIGIBILITY' USING ERRCODE='22023';END IF;
 IF NOT is_owner AND (admin_total+amount>limits.transaction_pence OR daily_total+amount>limits.admin_day_pence) THEN
  RETURN jsonb_build_object('reserved',false,'requiresOwnerApproval',true,'remainingTransactionAuthorityPence',greatest(0,limits.transaction_pence-admin_total),'remainingDailyAuthorityPence',greatest(0,limits.admin_day_pence-daily_total));
 END IF;
 INSERT INTO beauty.refund_authority_reservations(request_id,source_id,actor_id,owner_override,amount_pence,explanation) VALUES(request,source,actor,is_owner,amount,why);
 RETURN jsonb_build_object('requestId',request,'reserved',true,'amountPence',amount,'providerRecoverablePence',least(amount,greatest(0,payment.provider_recoverable_pence-reserved)),'platformExposurePence',greatest(0,amount-greatest(0,payment.provider_recoverable_pence-reserved)));
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_refund_authority_limits(integer,integer) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.reserve_refund_authority(uuid,uuid,bigint,text) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_refund_authority_limits(integer,integer),beauty.reserve_refund_authority(uuid,uuid,bigint,text) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.owner_refund_authority_limits(integer,integer),beauty.reserve_refund_authority(uuid,uuid,bigint,text) TO beauty_app;
