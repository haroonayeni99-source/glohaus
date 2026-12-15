-- Private operational records. No Stripe balance, fee, commission or existing
-- booking-policy version is rewritten. Public application rollout stays gated.
CREATE TABLE beauty.professional_recorded_payments (
 id uuid PRIMARY KEY,booking_id uuid REFERENCES beauty.bookings(id),professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),description text NOT NULL DEFAULT '' CHECK(length(description)<=120),contact_id uuid REFERENCES beauty.professional_contacts(id),
 amount_pence integer NOT NULL CHECK(amount_pence>0),apply_to_balance boolean NOT NULL DEFAULT true,method text NOT NULL CHECK(method IN('cash','bank_transfer','external_card','other')),
 received_on date NOT NULL,note text NOT NULL DEFAULT '' CHECK(length(note)<=300),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX recorded_payments_booking ON beauty.professional_recorded_payments(booking_id);
CREATE INDEX recorded_payments_owner ON beauty.professional_recorded_payments(professional_id,received_on);
CREATE TABLE beauty.professional_payment_voids (
 payment_id uuid PRIMARY KEY REFERENCES beauty.professional_recorded_payments(id),reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 300),voided_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE beauty.professional_recorded_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_recorded_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_payment_voids ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_payment_voids FORCE ROW LEVEL SECURITY;
CREATE POLICY recorded_payments_owner ON beauty.professional_recorded_payments FOR SELECT TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
CREATE POLICY recorded_voids_owner ON beauty.professional_payment_voids FOR SELECT TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.professional_recorded_payments r WHERE r.id=payment_id));
GRANT SELECT ON beauty.professional_recorded_payments,beauty.professional_payment_voids TO beauty_app;
GRANT SELECT,INSERT ON beauty.professional_recorded_payments,beauty.professional_payment_voids TO beauty_financial_worker;
CREATE POLICY recorded_payments_worker ON beauty.professional_recorded_payments TO beauty_financial_worker USING(true) WITH CHECK(true);
CREATE POLICY recorded_voids_worker ON beauty.professional_payment_voids TO beauty_financial_worker USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.my_booking_settlement(target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; b beauty.bookings; p beauty.payments; q beauty.financial_quotes; manual bigint; applied bigint; verified integer; unknown boolean; BEGIN
 SELECT pp.id INTO pro FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 SELECT * INTO b FROM beauty.bookings WHERE id=target AND professional_id=pro;
 IF b.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM beauty.payments WHERE booking_id=target;SELECT * INTO q FROM beauty.financial_quotes WHERE booking_id=target;
 SELECT coalesce(sum(r.amount_pence),0)::bigint,coalesce(sum(r.amount_pence) FILTER(WHERE r.apply_to_balance),0)::bigint INTO manual,applied FROM beauty.professional_recorded_payments r WHERE r.booking_id=target AND NOT EXISTS(SELECT 1 FROM beauty.professional_payment_voids v WHERE v.payment_id=r.id);
 unknown:=b.status NOT IN('confirmed','completed') OR coalesce(p.refunded_pence,0)>0 OR (coalesce(p.captured_pence,0)>0 AND q.id IS NULL) OR EXISTS(SELECT 1 FROM beauty.booking_disputes d WHERE d.booking_id=target AND d.status NOT IN('won','warning_closed'));
 verified:=CASE WHEN unknown THEN NULL ELSE greatest(0,least(b.price_pence,coalesce(p.captured_pence,0)-coalesce(q.customer_platform_fee_pence,0))) END;
 RETURN jsonb_build_object('bookingId',b.id,'serviceValuePence',b.price_pence,'stripeVerifiedServicePence',verified,'professionallyRecordedPence',manual,'professionallyAppliedPence',applied,'outstandingPence',CASE WHEN unknown THEN NULL ELSE greatest(0,b.price_pence-verified-applied) END,'requiresReconciliation',unknown,
 'records',(SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('voided',v.payment_id IS NOT NULL,'voidReason',v.reason) ORDER BY r.received_on,r.id),'[]') FROM beauty.professional_recorded_payments r LEFT JOIN beauty.professional_payment_voids v ON v.payment_id=r.id WHERE r.booking_id=target));
END $$;
CREATE FUNCTION beauty.record_my_offplatform_payment(record_id uuid,target uuid,amount integer,method text,received date,memo text,allocate boolean DEFAULT true) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; b beauty.bookings; balance jsonb; existing beauty.professional_recorded_payments; BEGIN
 balance:=beauty.my_booking_settlement(target); SELECT * INTO b FROM beauty.bookings WHERE id=target;pro:=b.professional_id;
 IF NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pro=ANY(r.test_professionals)) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('recorded-payment:'||target::text,0));
 SELECT * INTO existing FROM beauty.professional_recorded_payments WHERE id=record_id;
 IF existing.id IS NOT NULL THEN
  IF existing.booking_id=target AND existing.amount_pence=amount AND existing.method=method AND existing.received_on=received AND existing.note=memo AND existing.apply_to_balance=allocate THEN RETURN existing.id; END IF;
  RAISE EXCEPTION 'PAYMENT_RECORD_CONFLICT' USING ERRCODE='22023';
 END IF;
 balance:=beauty.my_booking_settlement(target);
 IF record_id IS NULL OR amount IS NULL OR amount<=0 OR method IS NULL OR method NOT IN('cash','bank_transfer','external_card','other') OR memo IS NULL OR length(memo)>300 OR received IS NULL OR received>(now() AT TIME ZONE 'Europe/London')::date OR received<(b.created_at AT TIME ZONE 'Europe/London')::date OR allocate IS NULL OR (allocate AND (b.status NOT IN('confirmed','completed') OR (balance->>'requiresReconciliation')::boolean OR amount>(balance->>'outstandingPence')::integer)) OR (NOT allocate AND b.status NOT IN('confirmed','completed','cancelled','no_show')) THEN RAISE EXCEPTION 'INVALID_SETTLEMENT' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.professional_recorded_payments(id,booking_id,professional_id,amount_pence,method,received_on,note,apply_to_balance) VALUES(record_id,target,pro,amount,method,received,memo,allocate); RETURN record_id;
END $$;
CREATE FUNCTION beauty.void_my_offplatform_payment(target uuid,reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE row beauty.professional_recorded_payments; BEGIN
 SELECT * INTO row FROM beauty.professional_recorded_payments WHERE id=target;
 IF row.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM beauty.my_booking_settlement(row.booking_id);
 IF NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR row.professional_id=ANY(r.test_professionals)) OR reason IS NULL OR length(trim(reason)) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('recorded-payment:'||row.booking_id::text,0));
 INSERT INTO beauty.professional_payment_voids(payment_id,reason) VALUES(target,trim(reason)) ON CONFLICT DO NOTHING;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_financial_worker;
ALTER FUNCTION beauty.my_booking_settlement(uuid) OWNER TO beauty_financial_worker;
ALTER FUNCTION beauty.record_my_offplatform_payment(uuid,uuid,integer,text,date,text,boolean) OWNER TO beauty_financial_worker;
ALTER FUNCTION beauty.void_my_offplatform_payment(uuid,text) OWNER TO beauty_financial_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_financial_worker;
REVOKE ALL ON FUNCTION beauty.my_booking_settlement(uuid),beauty.record_my_offplatform_payment(uuid,uuid,integer,text,date,text,boolean),beauty.void_my_offplatform_payment(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_booking_settlement(uuid),beauty.record_my_offplatform_payment(uuid,uuid,integer,text,date,text,boolean),beauty.void_my_offplatform_payment(uuid,text) TO beauty_app;

-- Exclusive customer-owned invitation holds are separate from payment holds.
-- Expiry is checked synchronously; delayed cleanup cannot keep a slot blocked.
ALTER TABLE beauty.professional_waitlist_settings ADD COLUMN reservation_minutes integer NOT NULL DEFAULT 5 CHECK(reservation_minutes IN(5,10,15));
CREATE TABLE beauty.waitlist_slot_holds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),offer_id uuid NOT NULL UNIQUE REFERENCES beauty.waitlist_offers(id),
 professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),customer_id uuid NOT NULL REFERENCES beauty.users(id),service_id uuid NOT NULL REFERENCES beauty.services(id),
 starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'held' CHECK(status IN('held','released','expired','converted')),booking_id uuid REFERENCES beauty.bookings(id),CHECK(ends_at>starts_at)
);
CREATE INDEX slot_holds_active ON beauty.waitlist_slot_holds(professional_id,starts_at,ends_at) WHERE status='held';
CREATE INDEX slot_holds_customer ON beauty.waitlist_slot_holds(customer_id);
CREATE INDEX slot_holds_service ON beauty.waitlist_slot_holds(service_id);
CREATE INDEX slot_holds_booking ON beauty.waitlist_slot_holds(booking_id) WHERE booking_id IS NOT NULL;
ALTER TABLE beauty.waitlist_slot_holds ENABLE ROW LEVEL SECURITY;ALTER TABLE beauty.waitlist_slot_holds FORCE ROW LEVEL SECURITY;
CREATE POLICY slot_holds_participant ON beauty.waitlist_slot_holds FOR SELECT TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id) OR EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=customer_id AND u.auth_id=beauty.auth_id() AND u.status='active'));
GRANT SELECT ON beauty.waitlist_slot_holds TO beauty_app;
GRANT SELECT,INSERT,UPDATE ON beauty.waitlist_slot_holds TO beauty_booking_ops;
CREATE POLICY slot_holds_booking ON beauty.waitlist_slot_holds TO beauty_booking_ops USING(true) WITH CHECK(true);
GRANT SELECT ON beauty.waitlist_offers,beauty.waitlist_requests,beauty.professional_waitlist_settings,beauty.business_suite_rollout TO beauty_booking_ops;
CREATE POLICY slot_offer_booking ON beauty.waitlist_offers FOR SELECT TO beauty_booking_ops USING(true);
CREATE POLICY slot_request_booking ON beauty.waitlist_requests FOR SELECT TO beauty_booking_ops USING(true);
CREATE POLICY slot_setting_booking ON beauty.professional_waitlist_settings FOR SELECT TO beauty_booking_ops USING(true);
CREATE POLICY slot_rollout_booking ON beauty.business_suite_rollout FOR SELECT TO beauty_booking_ops USING(true);
CREATE FUNCTION beauty.claim_my_waitlist_slot(target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid; f record; h beauty.waitlist_slot_holds; duration integer; padding interval; BEGIN
 uid:=beauty.customer_notification_actor();
 PERFORM pg_advisory_xact_lock(hashtextextended('waitlist-customer:'||uid::text,0));
 SELECT o.*,w.professional_id,w.customer_id,w.service_id,w.status AS request_status INTO f FROM beauty.waitlist_offers o JOIN beauty.waitlist_requests w ON w.id=o.request_id WHERE o.id=target AND w.customer_id=uid;
 IF f.id IS NULL OR f.request_status<>'waiting' OR f.expires_at<=now() OR NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR f.professional_id=ANY(r.test_professionals)) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(f.professional_id::text,0));
 PERFORM beauty.customer_notification_actor();
 SELECT o.*,w.professional_id,w.customer_id,w.service_id,w.status AS request_status INTO f FROM beauty.waitlist_offers o JOIN beauty.waitlist_requests w ON w.id=o.request_id WHERE o.id=target AND w.customer_id=uid;
 IF f.id IS NULL OR f.request_status<>'waiting' OR f.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'HOLD_NO_LONGER_AVAILABLE' USING ERRCODE='22023'; END IF;
 UPDATE beauty.waitlist_slot_holds SET status='expired' WHERE professional_id=f.professional_id AND status='held' AND expires_at<=now();
 SELECT * INTO h FROM beauty.waitlist_slot_holds WHERE offer_id=target;
 IF h.id IS NOT NULL THEN
  IF h.status='held' AND h.expires_at>clock_timestamp() THEN RETURN to_jsonb(h); END IF;
  RAISE EXCEPTION 'HOLD_NO_LONGER_AVAILABLE' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM beauty.waitlist_slot_holds WHERE customer_id=uid AND status='held' AND expires_at>now()) THEN RAISE EXCEPTION 'ACTIVE_HOLD_EXISTS' USING ERRCODE='22023'; END IF;
 SELECT s.duration_minutes INTO duration FROM beauty.waitlist_public_service(f.service_id)s;
 IF duration IS NULL OR extract(epoch FROM f.starts_at)%900<>0 OR f.starts_at>clock_timestamp()+interval '90 days' OR f.starts_at<clock_timestamp()+interval '1 hour' OR EXISTS(SELECT 1 FROM beauty.professional_client_blocks b WHERE b.professional_id=f.professional_id AND b.customer_id=uid AND b.blocked) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM beauty.waitlist_public_service(f.service_id) current_service CROSS JOIN LATERAL jsonb_array_elements(current_service.hours) hour_rule WHERE (hour_rule->>'weekday')::integer=extract(dow FROM f.starts_at AT TIME ZONE 'Europe/London') AND (hour_rule->>'start')::integer<=extract(hour FROM f.starts_at AT TIME ZONE 'Europe/London')*60+extract(minute FROM f.starts_at AT TIME ZONE 'Europe/London') AND (hour_rule->>'end')::integer>=extract(epoch FROM (((f.starts_at+duration*interval '1 minute') AT TIME ZONE 'Europe/London')-date_trunc('day',f.starts_at AT TIME ZONE 'Europe/London')))/60) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM beauty.booking_busy(f.professional_id,f.starts_at,f.starts_at+duration*interval '1 minute')) THEN RAISE EXCEPTION 'SLOT_TAKEN' USING ERRCODE='23P01'; END IF;
 INSERT INTO beauty.waitlist_slot_holds(offer_id,professional_id,customer_id,service_id,starts_at,ends_at,expires_at)
 VALUES(target,f.professional_id,uid,f.service_id,f.starts_at,f.starts_at+duration*interval '1 minute',least(f.expires_at,f.starts_at,now()+coalesce((SELECT reservation_minutes FROM beauty.professional_waitlist_settings WHERE professional_id=f.professional_id),5)*interval '1 minute')) RETURNING * INTO h;
 RETURN to_jsonb(h);
END $$;
CREATE FUNCTION beauty.release_my_waitlist_slot(target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid:=beauty.customer_notification_actor(); pro uuid; BEGIN
 SELECT professional_id INTO pro FROM beauty.waitlist_slot_holds WHERE id=target AND customer_id=uid;
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(pro::text,0));
 UPDATE beauty.waitlist_slot_holds SET status='released' WHERE id=target AND customer_id=uid AND status='held';
END $$;
-- Availability remains anonymous by default; only an authenticated customer's own
-- hold is omitted, and the booking trigger still checks the exact service/window.
ALTER FUNCTION beauty.booking_busy(uuid,timestamptz,timestamptz) RENAME TO booking_busy_before_slot_holds;
CREATE FUNCTION beauty.booking_busy(target uuid,day_start timestamptz,day_end timestamptz) RETURNS TABLE(starts_at timestamptz,ends_at timestamptz) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE padding interval; BEGIN
 IF day_end<=day_start OR day_end-day_start>interval '3 days' THEN RETURN; END IF;
 RETURN QUERY SELECT b.starts_at,b.ends_at FROM beauty.booking_busy_before_slot_holds(target,day_start,day_end)b;
 padding:=coalesce((SELECT (buffer_minutes+travel_buffer_minutes)*interval '1 minute' FROM beauty.calendar_preferences WHERE professional_id=target),interval '0');
 RETURN QUERY SELECT h.starts_at-padding,h.ends_at+padding FROM beauty.waitlist_slot_holds h WHERE h.professional_id=target AND h.status='held' AND h.expires_at>clock_timestamp() AND EXISTS(SELECT 1 FROM beauty.waitlist_offers active_offer JOIN beauty.waitlist_requests active_request ON active_request.id=active_offer.request_id WHERE active_offer.id=h.offer_id AND active_request.status='waiting') AND h.starts_at-padding<day_end AND h.ends_at+padding>day_start
 AND NOT EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=h.customer_id AND u.auth_id=beauty.auth_id() AND u.status='active');
END $$;
CREATE FUNCTION beauty.guard_waitlist_slot_hold() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE h beauty.waitlist_slot_holds; padding interval; BEGIN
 IF NEW.status NOT IN('confirmed','payment_pending') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.starts_at=OLD.starts_at AND NEW.ends_at=OLD.ends_at AND NEW.professional_id=OLD.professional_id THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.professional_id::text,0));
 padding:=coalesce((SELECT (buffer_minutes+travel_buffer_minutes)*interval '1 minute' FROM beauty.calendar_preferences WHERE professional_id=NEW.professional_id),interval '0');
 FOR h IN SELECT held.* FROM beauty.waitlist_slot_holds held WHERE EXISTS(SELECT 1 FROM beauty.waitlist_offers active_offer JOIN beauty.waitlist_requests active_request ON active_request.id=active_offer.request_id WHERE active_offer.id=held.offer_id AND active_request.status='waiting') AND professional_id=NEW.professional_id AND status='held' AND expires_at>now() AND starts_at-padding<NEW.ends_at AND ends_at+padding>NEW.starts_at FOR UPDATE LOOP
  IF h.customer_id<>NEW.customer_id OR h.service_id<>NEW.service_id OR h.starts_at<>NEW.starts_at THEN RAISE EXCEPTION 'SLOT_TAKEN' USING ERRCODE='23P01'; END IF;
 END LOOP; RETURN NEW;
END $$;
CREATE TRIGGER zz_guard_waitlist_slot_hold BEFORE INSERT OR UPDATE ON beauty.bookings FOR EACH ROW EXECUTE FUNCTION beauty.guard_waitlist_slot_hold();
CREATE FUNCTION beauty.convert_waitlist_slot_hold() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 UPDATE beauty.waitlist_slot_holds SET status='converted',booking_id=NEW.id WHERE professional_id=NEW.professional_id AND customer_id=NEW.customer_id AND service_id=NEW.service_id AND starts_at=NEW.starts_at AND status='held' AND expires_at>now();RETURN NEW;
END $$;
CREATE TRIGGER convert_waitlist_slot_hold AFTER INSERT ON beauty.bookings FOR EACH ROW EXECUTE FUNCTION beauty.convert_waitlist_slot_hold();
GRANT CREATE ON SCHEMA beauty TO beauty_booking_ops;
ALTER FUNCTION beauty.claim_my_waitlist_slot(uuid) OWNER TO beauty_booking_ops;ALTER FUNCTION beauty.release_my_waitlist_slot(uuid) OWNER TO beauty_booking_ops;
ALTER FUNCTION beauty.booking_busy(uuid,timestamptz,timestamptz) OWNER TO beauty_booking_ops;ALTER FUNCTION beauty.guard_waitlist_slot_hold() OWNER TO beauty_booking_ops;ALTER FUNCTION beauty.convert_waitlist_slot_hold() OWNER TO beauty_booking_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_booking_ops;
REVOKE ALL ON FUNCTION beauty.claim_my_waitlist_slot(uuid),beauty.release_my_waitlist_slot(uuid),beauty.guard_waitlist_slot_hold(),beauty.convert_waitlist_slot_hold(),beauty.booking_busy(uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.claim_my_waitlist_slot(uuid),beauty.release_my_waitlist_slot(uuid),beauty.booking_busy(uuid,timestamptz,timestamptz) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.booking_busy(uuid,timestamptz,timestamptz) TO beauty_catalog,beauty_notification_ops;
GRANT EXECUTE ON FUNCTION beauty.customer_notification_actor(),beauty.waitlist_public_service(uuid) TO beauty_booking_ops;
GRANT SELECT ON beauty.booking_disputes TO beauty_financial_worker;
CREATE POLICY recorded_payment_dispute_read ON beauty.booking_disputes FOR SELECT TO beauty_financial_worker USING(true);

-- Professionals may waive their discretionary security deposit for a trusted
-- returning customer. The existing platform commission advance, booking fee,
-- mandatory full payment and affirmative policy acknowledgement remain due.
CREATE TABLE beauty.professional_trust_settings (
 professional_id uuid PRIMARY KEY REFERENCES beauty.professional_profiles(id),enabled boolean NOT NULL DEFAULT false,
 minimum_completed integer NOT NULL DEFAULT 3 CHECK(minimum_completed BETWEEN 1 AND 100),maximum_price_pence integer NOT NULL DEFAULT 50000 CHECK(maximum_price_pence BETWEEN 1 AND 1000000)
);
CREATE TABLE beauty.professional_trusted_clients (
 professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),customer_id uuid NOT NULL REFERENCES beauty.users(id),
 enabled boolean NOT NULL DEFAULT false,expires_at timestamptz NOT NULL,updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(professional_id,customer_id)
);
CREATE INDEX trusted_client_customer ON beauty.professional_trusted_clients(customer_id);
ALTER TABLE beauty.professional_trust_settings ENABLE ROW LEVEL SECURITY;ALTER TABLE beauty.professional_trust_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_trusted_clients ENABLE ROW LEVEL SECURITY;ALTER TABLE beauty.professional_trusted_clients FORCE ROW LEVEL SECURITY;
CREATE POLICY trust_settings_owner ON beauty.professional_trust_settings TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id)) WITH CHECK(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
CREATE POLICY trusted_clients_owner ON beauty.professional_trusted_clients TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id)) WITH CHECK(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
GRANT SELECT,INSERT ON beauty.professional_trust_settings,beauty.professional_trusted_clients TO beauty_app;
GRANT UPDATE(enabled,minimum_completed,maximum_price_pence) ON beauty.professional_trust_settings TO beauty_app;
GRANT UPDATE(enabled,expires_at,updated_at) ON beauty.professional_trusted_clients TO beauty_app;
GRANT SELECT ON beauty.professional_trust_settings,beauty.professional_trusted_clients,beauty.booking_disputes TO beauty_booking_ops;
CREATE POLICY trust_settings_booking ON beauty.professional_trust_settings FOR SELECT TO beauty_booking_ops USING(true);
CREATE POLICY trusted_clients_booking ON beauty.professional_trusted_clients FOR SELECT TO beauty_booking_ops USING(true);
CREATE POLICY trust_dispute_booking ON beauty.booking_disputes FOR SELECT TO beauty_booking_ops USING(true);
CREATE FUNCTION beauty.trusted_client_advance(pro uuid,price integer) RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid; settings beauty.professional_trust_settings; amount integer; BEGIN
 IF current_setting('app.business_suite_enabled',true) IS DISTINCT FROM 'true' OR NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pro=ANY(r.test_professionals)) THEN RETURN NULL; END IF;
 SELECT u.id INTO uid FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id AND r.role='customer' WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 SELECT * INTO settings FROM beauty.professional_trust_settings WHERE professional_id=pro AND enabled;
 IF uid IS NULL OR settings.professional_id IS NULL OR price>settings.maximum_price_pence OR NOT coalesce((beauty.professional_access_state(pro)->>'verified')::boolean,false) OR NOT EXISTS(SELECT 1 FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE pp.id=pro AND pp.publication_status='published' AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())) THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM beauty.professional_trusted_clients t WHERE t.professional_id=pro AND t.customer_id=uid AND t.enabled AND t.expires_at>now()) OR EXISTS(SELECT 1 FROM beauty.professional_client_blocks b WHERE b.professional_id=pro AND b.customer_id=uid AND b.blocked) THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM beauty.bookings b WHERE b.professional_id=pro AND b.customer_id=uid AND b.status='no_show' AND b.starts_at>now()-interval '1 year') OR EXISTS(SELECT 1 FROM beauty.booking_disputes d JOIN beauty.bookings b ON b.id=d.booking_id WHERE b.professional_id=pro AND b.customer_id=uid AND d.status NOT IN('won','warning_closed')) THEN RETURN NULL; END IF;
 IF (SELECT count(*) FROM beauty.bookings b JOIN beauty.payments p ON p.booking_id=b.id WHERE b.professional_id=pro AND b.customer_id=uid AND b.status='completed' AND b.completed_at<=now() AND p.status='paid' AND p.captured_pence>=b.deposit_pence AND b.deposit_pence>0 AND p.refunded_pence=0)<settings.minimum_completed THEN RETURN NULL; END IF;
 amount:=round(price::numeric*(beauty.resolve_service_commission(pro)->>'basisPoints')::integer/10000)::integer;
 -- A positive advance remains required by the existing financial contract. Never
 -- invent a substitute charge, waive a fee, defer commission or change its rate.
 IF amount<=0 OR amount>=price THEN RETURN NULL; END IF;RETURN amount;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_booking_ops;
ALTER FUNCTION beauty.trusted_client_advance(uuid,integer) OWNER TO beauty_booking_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_booking_ops;
REVOKE ALL ON FUNCTION beauty.trusted_client_advance(uuid,integer) FROM PUBLIC,anon,authenticated;
-- Used only by private policy/booking functions, not exposed as a customer API.
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.public_service_policy(uuid)'::regprocedure) INTO ddl;
 IF strpos(ddl,'result:=jsonb_build_object(''professionalId''')=0 THEN RAISE EXCEPTION 'TRUST_POLICY_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'DECLARE s beauty.services;','DECLARE s beauty.services; trusted_advance integer; original_deposit integer;');
 ddl:=replace(ddl,'result:=jsonb_build_object(''professionalId''', 'original_deposit:=dep; trusted_advance:=beauty.trusted_client_advance(s.professional_id,s.price_pence); IF trusted_advance IS NOT NULL AND dep<s.price_pence AND rules->>''paymentRequirement''<>''full'' AND trusted_advance<dep THEN dep:=trusted_advance; ELSE trusted_advance:=NULL; END IF; result:=jsonb_build_object(''professionalId''');
 ddl:=replace(ddl,'RETURN result||jsonb_build_object(''token'',md5(result::text));','IF trusted_advance IS NOT NULL THEN result:=result||jsonb_build_object(''trustedDepositExemption'',true,''originalRequiredDepositPence'',original_deposit,''mandatoryAdvancePence'',trusted_advance); END IF; RETURN result||jsonb_build_object(''token'',md5(result::text));');
 EXECUTE ddl;
 SELECT pg_get_functiondef('beauty.enforce_required_deposit_cap()'::regprocedure) INTO ddl;
 IF strpos(ddl,'IF is_verified AND NEW.deposit_pence=NEW.price_pence')=0 THEN RAISE EXCEPTION 'TRUST_GUARD_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'IF is_verified AND NEW.deposit_pence=NEW.price_pence', $patch$IF is_verified AND TG_OP='INSERT' THEN
 snapshot:=nullif(current_setting('app.policy_acceptance',true),'')::jsonb;
 IF snapshot->>'trustedDepositExemption'='true' AND snapshot->>'serviceId'=NEW.service_id::text
 AND (snapshot->>'pricePence')::integer=NEW.price_pence AND (snapshot->>'depositPence')::integer=NEW.deposit_pence
 AND snapshot->>'paymentRequirement'<>'full' AND NOT coalesce((snapshot->>'fullPrepayment')::boolean,false)
 AND NEW.deposit_pence=beauty.trusted_client_advance(NEW.professional_id,NEW.price_pence) THEN RETURN NEW; END IF;
 END IF;
 IF is_verified AND NEW.deposit_pence=NEW.price_pence$patch$);
 EXECUTE ddl;
END $$;

-- Append-only, point-in-time capacity observations. Store intervals only, never
-- external event titles, customer identities or health information. No backfill.
CREATE TABLE beauty.professional_capacity_observations (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),transaction_id bigint NOT NULL DEFAULT txid_current(),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),verified_through timestamptz NOT NULL DEFAULT clock_timestamp(),state_valid_until timestamptz,horizon_end timestamptz,UNIQUE(professional_id,transaction_id)
);
CREATE INDEX capacity_owner_time ON beauty.professional_capacity_observations(professional_id,observed_at);
ALTER TABLE beauty.professional_capacity_observations ENABLE ROW LEVEL SECURITY;ALTER TABLE beauty.professional_capacity_observations FORCE ROW LEVEL SECURITY;
CREATE POLICY capacity_owner ON beauty.professional_capacity_observations FOR SELECT TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
GRANT SELECT ON beauty.professional_capacity_observations TO beauty_app;
GRANT SELECT,INSERT ON beauty.professional_capacity_observations TO beauty_booking_ops;
GRANT USAGE,SELECT ON SEQUENCE beauty.professional_capacity_observations_id_seq TO beauty_booking_ops;
CREATE POLICY capacity_recorder ON beauty.professional_capacity_observations TO beauty_booking_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.observe_professional_capacity(pro uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE snapshot jsonb; previous beauty.professional_capacity_observations; first_day timestamptz:=(now() AT TIME ZONE 'Europe/London')::date::timestamp AT TIME ZONE 'Europe/London'; horizon timestamptz:=first_day+interval '91 days'; BEGIN
 IF pro IS NULL OR NOT EXISTS(SELECT 1 FROM beauty.professional_profiles WHERE id=pro) THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('capacity:'||pro::text,0));
 IF EXISTS(SELECT 1 FROM beauty.professional_capacity_observations WHERE professional_id=pro AND transaction_id=txid_current()) THEN RETURN; END IF;
 SELECT jsonb_build_object('timezone','Europe/London','horizon',horizon,'rules',(SELECT coalesce(jsonb_agg(jsonb_build_array(weekday,start_minute,end_minute)),'[]') FROM beauty.availability_rules WHERE professional_id=pro),
 'paddingMinutes',coalesce((SELECT buffer_minutes+travel_buffer_minutes FROM beauty.calendar_preferences WHERE professional_id=pro),0),
 'blocks',(SELECT coalesce(jsonb_agg(jsonb_build_array(starts_at,ends_at)),'[]') FROM beauty.availability_blocks WHERE professional_id=pro AND starts_at<horizon AND ends_at>first_day),
 'external',(SELECT coalesce(jsonb_agg(jsonb_build_array(b.starts_at,b.ends_at)),'[]') FROM beauty.external_calendar_busy b JOIN beauty.business_connections c ON c.id=b.connection_id WHERE b.professional_id=pro AND c.provider IN('google','outlook','ics') AND c.status<>'disconnected' AND b.starts_at<horizon AND b.ends_at>first_day),
 'externalValidUntil',(SELECT min(CASE WHEN c.status<>'connected' OR c.last_success_at IS NULL THEN clock_timestamp() ELSE c.last_success_at+interval '10 minutes' END) FROM beauty.business_connections c WHERE c.professional_id=pro AND c.provider IN('google','outlook','ics') AND c.status<>'disconnected'),
 'appointments',(SELECT coalesce(jsonb_agg(jsonb_build_array(starts_at,ends_at)),'[]') FROM beauty.bookings WHERE professional_id=pro AND status IN('confirmed','completed','no_show') AND starts_at<horizon AND ends_at>first_day)) INTO snapshot;
 SELECT * INTO previous FROM beauty.professional_capacity_observations WHERE professional_id=pro ORDER BY observed_at DESC,id DESC LIMIT 1;
 -- A heartbeat may extend continuous verified coverage, never bridge a stale
 -- gap or alter an observed state. Avoid copying a calendar payload every poll.
 IF previous.id IS NOT NULL AND previous.data-'externalValidUntil'-'horizon'=snapshot-'externalValidUntil'-'horizon'
 AND coalesce(previous.state_valid_until,(previous.data->>'externalValidUntil')::timestamptz,'infinity'::timestamptz)<=previous.observed_at
 AND coalesce((snapshot->>'externalValidUntil')::timestamptz,'infinity'::timestamptz)<=clock_timestamp() THEN
 UPDATE beauty.professional_capacity_observations SET verified_through=clock_timestamp(),horizon_end=horizon WHERE id=previous.id;RETURN;END IF;
 IF previous.id IS NOT NULL AND previous.data-'externalValidUntil'-'horizon'=snapshot-'externalValidUntil'-'horizon'
 AND coalesce((snapshot->>'externalValidUntil')::timestamptz,'infinity'::timestamptz)>=clock_timestamp()
 AND coalesce(previous.state_valid_until,(previous.data->>'externalValidUntil')::timestamptz,'infinity'::timestamptz)>=clock_timestamp()
 AND coalesce(previous.horizon_end,(previous.data->>'horizon')::timestamptz)>=clock_timestamp() THEN
 UPDATE beauty.professional_capacity_observations SET verified_through=clock_timestamp(),state_valid_until=coalesce((snapshot->>'externalValidUntil')::timestamptz,'infinity'::timestamptz),horizon_end=horizon WHERE id=previous.id; RETURN; END IF;
 INSERT INTO beauty.professional_capacity_observations(professional_id,data,state_valid_until,horizon_end) VALUES(pro,snapshot,coalesce((snapshot->>'externalValidUntil')::timestamptz,'infinity'::timestamptz),horizon) ON CONFLICT(professional_id,transaction_id) DO NOTHING;
END $$;
CREATE FUNCTION beauty.record_capacity_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 IF TG_OP='DELETE' THEN PERFORM beauty.observe_professional_capacity(OLD.professional_id); ELSE PERFORM beauty.observe_professional_capacity(NEW.professional_id); END IF;RETURN NULL;
END $$;
-- Deferred observation sees the final state of multi-statement schedule saves.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['availability_rules','availability_blocks','calendar_preferences','external_calendar_busy','business_connections','bookings'] LOOP
 EXECUTE format('CREATE CONSTRAINT TRIGGER record_capacity_change AFTER INSERT OR UPDATE OR DELETE ON beauty.%I DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION beauty.record_capacity_change()',t);
 END LOOP;
END $$;
CREATE FUNCTION beauty.refresh_capacity_observations(batch_size integer DEFAULT 20) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; n integer:=0; BEGIN
 FOR pro IN SELECT p.id FROM beauty.professional_profiles p LEFT JOIN LATERAL(SELECT max(verified_through) AS last_at FROM beauty.professional_capacity_observations o WHERE o.professional_id=p.id)o ON true WHERE o.last_at IS NULL OR o.last_at<now()-interval '1 day' ORDER BY o.last_at NULLS FIRST,p.id LIMIT least(greatest(batch_size,1),50) LOOP
 PERFORM beauty.observe_professional_capacity(pro);n:=n+1;END LOOP;
 UPDATE beauty.waitlist_slot_holds h SET status='expired' WHERE h.status='held' AND (h.expires_at<=now() OR NOT EXISTS(SELECT 1 FROM beauty.waitlist_offers f JOIN beauty.waitlist_requests w ON w.id=f.request_id WHERE f.id=h.offer_id AND w.status='waiting'));
 RETURN n;
END $$;
CREATE FUNCTION beauty.my_historical_capacity(first_date date,last_date date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; period_start timestamptz:=first_date::timestamp AT TIME ZONE 'Europe/London';period_end timestamptz:=least((last_date+1)::timestamp AT TIME ZONE 'Europe/London',clock_timestamp());
 o record; known_end timestamptz; observed tstzrange; work tstzmultirange; blocked tstzmultirange; occupied tstzmultirange; available tstzmultirange;
 covered_seconds numeric:=0;capacity_seconds numeric:=0;occupied_seconds numeric:=0; BEGIN
 SELECT pp.id INTO pro FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF first_date IS NULL OR last_date IS NULL OR last_date<first_date OR last_date-first_date>366 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF period_end>period_start THEN
 FOR o IN WITH revisions AS(SELECT id,professional_id,observed_at,data||jsonb_build_object('horizon',coalesce(horizon_end,(data->>'horizon')::timestamptz),'externalValidUntil',coalesce(state_valid_until,(data->>'externalValidUntil')::timestamptz)) AS data,lead(observed_at,1,period_end) OVER(ORDER BY observed_at,id) AS until_at FROM beauty.professional_capacity_observations WHERE professional_id=pro)
 SELECT * FROM revisions WHERE observed_at<period_end AND until_at>period_start ORDER BY observed_at,id LOOP
 known_end:=least(o.until_at,period_end,(o.data->>'horizon')::timestamptz,coalesce((o.data->>'externalValidUntil')::timestamptz,'infinity'::timestamptz));
 IF known_end<=greatest(o.observed_at,period_start) THEN CONTINUE; END IF;
 observed:=tstzrange(greatest(o.observed_at,period_start),known_end,'[)');covered_seconds:=covered_seconds+extract(epoch FROM upper(observed)-lower(observed));
 SELECT coalesce(range_agg(tstzrange(s,e,'[)')),'{}'::tstzmultirange) INTO work FROM(
 SELECT ((d.day+(r->>1)::integer*interval '1 minute') AT TIME ZONE 'Europe/London') AS s,((d.day+(r->>2)::integer*interval '1 minute') AT TIME ZONE 'Europe/London') AS e
 FROM generate_series(0,((upper(observed)-interval '1 microsecond') AT TIME ZONE 'Europe/London')::date-(lower(observed) AT TIME ZONE 'Europe/London')::date)n CROSS JOIN LATERAL(SELECT (lower(observed) AT TIME ZONE 'Europe/London')::date+n AS day)d CROSS JOIN jsonb_array_elements(o.data->'rules')r WHERE extract(dow FROM d.day)=(r->>0)::integer)x WHERE e>s;
 SELECT coalesce(range_agg(tstzrange((r->>0)::timestamptz-(o.data->>'paddingMinutes')::integer*interval '1 minute',(r->>1)::timestamptz+(o.data->>'paddingMinutes')::integer*interval '1 minute','[)')),'{}'::tstzmultirange) INTO blocked FROM jsonb_array_elements((o.data->'blocks')||(o.data->'external'))r;
 SELECT coalesce(range_agg(tstzrange((r->>0)::timestamptz-(o.data->>'paddingMinutes')::integer*interval '1 minute',(r->>1)::timestamptz+(o.data->>'paddingMinutes')::integer*interval '1 minute','[)')),'{}'::tstzmultirange) INTO occupied FROM jsonb_array_elements(o.data->'appointments')r;
 available:=(work*tstzmultirange(observed))-blocked;
 SELECT capacity_seconds+coalesce(sum(extract(epoch FROM upper(r)-lower(r))),0) INTO capacity_seconds FROM unnest(available)r;
 SELECT occupied_seconds+coalesce(sum(extract(epoch FROM upper(r)-lower(r))),0) INTO occupied_seconds FROM unnest(available*occupied)r;
 END LOOP; END IF;
 RETURN jsonb_build_object('recordingStartedAt',(SELECT min(observed_at) FROM beauty.professional_capacity_observations WHERE professional_id=pro),'coveredElapsedMinutes',round(covered_seconds/60,2),'unknownElapsedMinutes',round(greatest(0,extract(epoch FROM period_end-period_start)-covered_seconds)/60,2),
 'availableCapacityMinutes',round(capacity_seconds/60,2),'occupiedIncludingBuffersMinutes',round(occupied_seconds/60,2),'unusedCapacityMinutes',round(greatest(0,capacity_seconds-occupied_seconds)/60,2),'occupancyPercent',CASE WHEN capacity_seconds>0 THEN round(100*occupied_seconds/capacity_seconds,2) ELSE NULL END,'observedThrough',period_end,'futureExcluded',true);
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_booking_ops;
ALTER FUNCTION beauty.observe_professional_capacity(uuid) OWNER TO beauty_booking_ops;ALTER FUNCTION beauty.record_capacity_change() OWNER TO beauty_booking_ops;
ALTER FUNCTION beauty.refresh_capacity_observations(integer) OWNER TO beauty_booking_ops;ALTER FUNCTION beauty.my_historical_capacity(date,date) OWNER TO beauty_booking_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_booking_ops;
REVOKE ALL ON FUNCTION beauty.observe_professional_capacity(uuid),beauty.record_capacity_change(),beauty.refresh_capacity_observations(integer),beauty.my_historical_capacity(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_historical_capacity(date,date) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.refresh_capacity_observations(integer) TO beauty_payment_worker;
-- Observe actual current state only; the instant before this migration is unknown.
DO $$ DECLARE pro uuid; BEGIN FOR pro IN SELECT id FROM beauty.professional_profiles LOOP PERFORM beauty.observe_professional_capacity(pro);END LOOP;END $$;
CREATE FUNCTION beauty.my_booking_trusted_advance_valid(target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(bool_and(t.snapshot->>'trustedDepositExemption'='true' AND t.snapshot->>'paymentRequirement'<>'full' AND NOT (t.snapshot->>'fullPrepayment')::boolean
 AND (t.snapshot->>'mandatoryAdvancePence')::integer=b.deposit_pence AND t.deposit_pence=b.deposit_pence AND t.price_pence=b.price_pence
 AND c.commission_pence=b.deposit_pence AND b.deposit_pence>0 AND (beauty.professional_access_state(b.professional_id)->>'verified')::boolean),false)
 FROM beauty.bookings b JOIN beauty.users u ON u.id=b.customer_id AND u.auth_id=beauty.auth_id() AND u.status='active'
 JOIN beauty.booking_policy_terms t ON t.booking_id=b.id AND t.acknowledgement_source='affirmative'
 JOIN beauty.booking_commission_terms c ON c.booking_id=b.id WHERE b.id=target
$$;
GRANT CREATE ON SCHEMA beauty TO beauty_booking_ops;
ALTER FUNCTION beauty.my_booking_trusted_advance_valid(uuid) OWNER TO beauty_booking_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_booking_ops;
REVOKE ALL ON FUNCTION beauty.my_booking_trusted_advance_valid(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_booking_trusted_advance_valid(uuid) TO beauty_app;
CREATE FUNCTION beauty.my_offplatform_report(first_date date,last_date date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; result jsonb; BEGIN
 SELECT pp.id INTO pro FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL;
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF first_date IS NULL OR last_date IS NULL OR last_date<first_date OR last_date-first_date>366 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM beauty.professional_recorded_payments WHERE professional_id=pro AND received_on BETWEEN first_date AND last_date)>10000 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 WITH manual AS(SELECT r.booking_id,sum(r.amount_pence) AS amount FROM beauty.professional_recorded_payments r WHERE r.professional_id=pro AND r.apply_to_balance AND NOT EXISTS(SELECT 1 FROM beauty.professional_payment_voids v WHERE v.payment_id=r.id) GROUP BY r.booking_id),
 balances AS(SELECT b.id,CASE WHEN coalesce(p.refunded_pence,0)>0 OR (coalesce(p.captured_pence,0)>0 AND q.id IS NULL) OR EXISTS(SELECT 1 FROM beauty.booking_disputes d WHERE d.booking_id=b.id AND d.status NOT IN('won','warning_closed')) THEN NULL ELSE greatest(0,b.price_pence-greatest(0,least(b.price_pence,coalesce(p.captured_pence,0)-coalesce(q.customer_platform_fee_pence,0)))-coalesce(m.amount,0)) END AS outstanding FROM beauty.bookings b LEFT JOIN beauty.payments p ON p.booking_id=b.id LEFT JOIN beauty.financial_quotes q ON q.booking_id=b.id LEFT JOIN manual m ON m.booking_id=b.id WHERE b.professional_id=pro AND b.status IN('confirmed','completed') AND (b.starts_at AT TIME ZONE 'Europe/London')::date BETWEEN first_date AND last_date)
 SELECT jsonb_build_object('knownOutstandingPence',(SELECT coalesce(sum(outstanding),0) FROM balances),'unreconciledBookings',(SELECT count(*) FROM balances WHERE outstanding IS NULL),'receipts',(SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('voided',v.payment_id IS NOT NULL,'voidReason',v.reason) ORDER BY r.received_on,r.id),'[]') FROM beauty.professional_recorded_payments r LEFT JOIN beauty.professional_payment_voids v ON v.payment_id=r.id WHERE r.professional_id=pro AND r.received_on BETWEEN first_date AND last_date)) INTO result;
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_financial_worker;
ALTER FUNCTION beauty.my_offplatform_report(date,date) OWNER TO beauty_financial_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_financial_worker;
REVOKE ALL ON FUNCTION beauty.my_offplatform_report(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_offplatform_report(date,date) TO beauty_app;
-- Sampling reuses hourly maintenance, independently of public feature flags.
-- Its optional observation work cannot roll back existing financial maintenance.
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.run_scheduled_maintenance()'::regprocedure) INTO ddl;
 IF strpos(ddl,'RETURN jsonb_build_object(')=0 THEN RAISE EXCEPTION 'CAPACITY_SAMPLER_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'RETURN jsonb_build_object(', 'BEGIN PERFORM beauty.refresh_capacity_observations(50); EXCEPTION WHEN OTHERS THEN RAISE WARNING ''CAPACITY_SAMPLER_FAILED''; END; RETURN jsonb_build_object(');
 EXECUTE ddl;
END $$;
CREATE OR REPLACE FUNCTION beauty.record_capacity_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; BEGIN
 pro:=CASE WHEN TG_OP='DELETE' THEN OLD.professional_id ELSE NEW.professional_id END;
 BEGIN PERFORM beauty.observe_professional_capacity(pro);
 EXCEPTION WHEN OTHERS THEN
  -- Explicit unknown marker prevents silently extending an outdated snapshot.
  INSERT INTO beauty.professional_capacity_observations(professional_id,data) VALUES(pro,'{"unknown":true}'::jsonb) ON CONFLICT(professional_id,transaction_id) DO NOTHING;
  RAISE WARNING 'CAPACITY_OBSERVATION_FAILED';
 END; RETURN NULL;
END $$;
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.my_historical_capacity(date,date)'::regprocedure) INTO ddl;
 ddl:=replace(ddl,'known_end:=least(', 'IF coalesce((o.data->>''unknown'')::boolean,false) THEN CONTINUE; END IF; known_end:=least(');EXECUTE ddl;
END $$;
GRANT SELECT ON beauty.business_suite_rollout TO beauty_financial_worker;
CREATE POLICY recorded_payment_rollout_read ON beauty.business_suite_rollout FOR SELECT TO beauty_financial_worker USING(true);
GRANT EXECUTE ON FUNCTION beauty.resolve_service_commission(uuid,timestamptz,boolean) TO beauty_booking_ops;
REVOKE ALL ON FUNCTION beauty.booking_busy_before_slot_holds(uuid,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated,beauty_app,beauty_catalog,beauty_notification_ops;

CREATE INDEX slot_holds_owner_history ON beauty.waitlist_slot_holds(professional_id,created_at);
-- Customer-requested rebooking is distinct from professional promotions. Use
-- the existing customer rebooking marketing choice for email and reminder push
-- preferences for devices; retain explicit per-professional opt-in and guards.
GRANT SELECT(user_id,rebooking) ON beauty.marketing_preferences TO beauty_notification_ops;
CREATE POLICY rebooking_marketing_choice ON beauty.marketing_preferences FOR SELECT TO beauty_notification_ops USING(true);
DO $$ DECLARE expression text;ddl text; BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO expression FROM pg_constraint WHERE conrelid='beauty.in_app_notifications'::regclass AND conname='in_app_notifications_kind_check';
 IF expression IS NULL THEN RAISE EXCEPTION 'NOTIFICATION_KIND_REVIEW_REQUIRED'; END IF;
 ALTER TABLE beauty.in_app_notifications DROP CONSTRAINT in_app_notifications_kind_check;
 EXECUTE format('ALTER TABLE beauty.in_app_notifications ADD CONSTRAINT in_app_notifications_kind_check CHECK ((%s) OR kind=''rebooking_reminder'')',expression);
 SELECT pg_get_functiondef('beauty.notification_category(text)'::regprocedure) INTO ddl;
 IF strpos(ddl,'''booking_reminder''')=0 THEN RAISE EXCEPTION 'NOTIFICATION_CATEGORY_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'''booking_reminder''','''booking_reminder'',''rebooking_reminder''');EXECUTE ddl;
 SELECT pg_get_functiondef('beauty.prepare_rebooking_reminders(integer,uuid[])'::regprocedure) INTO ddl;
 IF strpos(ddl,'''promotion''')=0 OR strpos(ddl,'beauty.notification_allowed(p.customer_id,''promotions'',''email'')')=0 THEN RAISE EXCEPTION 'REBOOKING_CHANNEL_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'''promotion''','''rebooking_reminder''');
 ddl:=replace(ddl,'beauty.notification_allowed(p.customer_id,''promotions'',''email'')','EXISTS(SELECT 1 FROM beauty.marketing_preferences m WHERE m.user_id=p.customer_id AND m.rebooking)');
 ddl:=replace(ddl,'beauty.notification_allowed(p.customer_id,''promotions'',''push'')','beauty.notification_allowed(p.customer_id,''reminders'',''push'')');EXECUTE ddl;
 SELECT pg_get_functiondef('beauty.claim_professional_alert_emails()'::regprocedure) INTO ddl;
 IF strpos(ddl,'AND beauty.arrival_notice_current(i.id) AND beauty.waitlist_notice_current(i.id)')=0 THEN RAISE EXCEPTION 'REBOOKING_EMAIL_CLAIM_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'AND beauty.arrival_notice_current(i.id) AND beauty.waitlist_notice_current(i.id)','AND beauty.arrival_notice_current(i.id) AND beauty.waitlist_notice_current(i.id) AND (coalesce(i.event_key,'''') NOT LIKE ''rebooking:%'' OR EXISTS(SELECT 1 FROM beauty.marketing_preferences m WHERE m.user_id=i.user_id AND m.rebooking))');EXECUTE ddl;
END $$;

GRANT UPDATE(verified_through,state_valid_until,horizon_end) ON beauty.professional_capacity_observations TO beauty_booking_ops;
CREATE INDEX recorded_receipt_contact ON beauty.professional_recorded_payments(contact_id) WHERE contact_id IS NOT NULL;
GRANT SELECT(id,professional_id,archived) ON beauty.professional_contacts TO beauty_financial_worker;
CREATE POLICY receipt_contact_lookup ON beauty.professional_contacts FOR SELECT TO beauty_financial_worker USING(true);
CREATE FUNCTION beauty.record_my_external_receipt(record_id uuid,amount integer,payment_method text,received date,memo text,service_description text,contact uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; existing beauty.professional_recorded_payments; BEGIN
 SELECT pp.id INTO pro FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 IF pro IS NULL OR NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pro=ANY(r.test_professionals)) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('external-receipt:'||record_id::text,0));
 SELECT * INTO existing FROM beauty.professional_recorded_payments WHERE id=record_id;
 IF existing.id IS NOT NULL THEN
  IF existing.professional_id=pro AND existing.booking_id IS NULL AND existing.amount_pence=amount AND existing.method=payment_method AND existing.received_on=received AND existing.note=memo AND existing.description=service_description AND existing.contact_id IS NOT DISTINCT FROM contact THEN RETURN existing.id; END IF;
  RAISE EXCEPTION 'PAYMENT_RECORD_CONFLICT' USING ERRCODE='22023'; END IF;
 IF record_id IS NULL OR amount IS NULL OR amount NOT BETWEEN 1 AND 100000000 OR payment_method IS NULL OR payment_method NOT IN('cash','bank_transfer','external_card','other') OR received IS NULL OR received<date '2000-01-01' OR received>(now() AT TIME ZONE 'Europe/London')::date OR memo IS NULL OR length(memo)>300 OR service_description IS NULL OR length(trim(service_description)) NOT BETWEEN 1 AND 120 OR (contact IS NOT NULL AND NOT EXISTS(SELECT 1 FROM beauty.professional_contacts c WHERE c.id=contact AND c.professional_id=pro AND NOT c.archived)) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.professional_recorded_payments(id,professional_id,amount_pence,method,received_on,note,description,contact_id,apply_to_balance) VALUES(record_id,pro,amount,payment_method,received,memo,service_description,contact,false);RETURN record_id;
END $$;
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.void_my_offplatform_payment(uuid,text)'::regprocedure) INTO ddl;
 ddl:=replace(ddl,'PERFORM beauty.my_booking_settlement(row.booking_id);', 'IF row.booking_id IS NULL THEN IF NOT EXISTS(SELECT 1 FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE pp.id=row.professional_id AND u.auth_id=beauty.auth_id() AND u.status=''active'' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())) THEN RAISE EXCEPTION ''FORBIDDEN'' USING ERRCODE=''42501''; END IF; ELSE PERFORM beauty.my_booking_settlement(row.booking_id);END IF;');
 ddl:=replace(ddl,'''recorded-payment:''||row.booking_id::text','''recorded-payment:''||coalesce(row.booking_id,row.id)::text');EXECUTE ddl;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_financial_worker;
ALTER FUNCTION beauty.record_my_external_receipt(uuid,integer,text,date,text,text,uuid) OWNER TO beauty_financial_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_financial_worker;
REVOKE ALL ON FUNCTION beauty.record_my_external_receipt(uuid,integer,text,date,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.record_my_external_receipt(uuid,integer,text,date,text,text,uuid) TO beauty_app;
-- Personal waiting-list delivery preferences do not alter essential appointment
-- notices. Joining a list and per-professional rollout remain separate guards.
CREATE TABLE beauty.customer_waitlist_preferences (
 customer_id uuid PRIMARY KEY REFERENCES beauty.users(id),email_enabled boolean NOT NULL DEFAULT true,push_enabled boolean NOT NULL DEFAULT true,updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE beauty.customer_waitlist_preferences ENABLE ROW LEVEL SECURITY;ALTER TABLE beauty.customer_waitlist_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY waitlist_delivery_owner ON beauty.customer_waitlist_preferences FOR SELECT TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=customer_id AND u.auth_id=beauty.auth_id() AND u.status='active'));
GRANT SELECT ON beauty.customer_waitlist_preferences TO beauty_app;
GRANT SELECT,INSERT,UPDATE ON beauty.customer_waitlist_preferences TO beauty_notification_ops;
CREATE POLICY waitlist_delivery_worker ON beauty.customer_waitlist_preferences TO beauty_notification_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.set_my_waitlist_delivery(email boolean,push boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid:=beauty.customer_notification_actor(); BEGIN
 IF email IS NULL OR push IS NULL THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.customer_waitlist_preferences(customer_id,email_enabled,push_enabled) VALUES(uid,email,push) ON CONFLICT(customer_id) DO UPDATE SET email_enabled=excluded.email_enabled,push_enabled=excluded.push_enabled,updated_at=clock_timestamp();
 IF NOT email THEN UPDATE beauty.notification_outbox o SET delivery_status='suppressed',last_error='WAITLIST_EMAIL_OPTED_OUT',claimed_until=NULL FROM beauty.in_app_notifications i WHERE i.id=o.notification_id AND i.user_id=uid AND i.kind='waitlist_available' AND o.sent_at IS NULL AND (o.claimed_until IS NULL OR o.claimed_until<now()); END IF;
 IF NOT push THEN UPDATE beauty.push_deliveries d SET status='skipped',last_error='WAITLIST_PUSH_OPTED_OUT',claimed_until=NULL FROM beauty.in_app_notifications i WHERE i.id=d.notification_id AND i.user_id=uid AND i.kind='waitlist_available' AND d.status='pending' AND (d.claimed_until IS NULL OR d.claimed_until<now()); END IF;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.set_my_waitlist_delivery(boolean,boolean) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.set_my_waitlist_delivery(boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.set_my_waitlist_delivery(boolean,boolean) TO beauty_app;
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.prepare_waitlist_offers(integer,uuid[])'::regprocedure) INTO ddl;
 IF strpos(ddl,'beauty.notification_allowed(candidate.customer_id,''reminders'',''email'')')=0 THEN RAISE EXCEPTION 'WAITLIST_CHANNEL_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'beauty.notification_allowed(candidate.customer_id,''reminders'',''email'')','beauty.notification_allowed(candidate.customer_id,''reminders'',''email'') AND coalesce((SELECT email_enabled FROM beauty.customer_waitlist_preferences WHERE customer_id=candidate.customer_id),true)');
 ddl:=replace(ddl,'beauty.notification_allowed(candidate.customer_id,''reminders'',''push'')','beauty.notification_allowed(candidate.customer_id,''reminders'',''push'') AND coalesce((SELECT push_enabled FROM beauty.customer_waitlist_preferences WHERE customer_id=candidate.customer_id),true)');EXECUTE ddl;
 SELECT pg_get_functiondef('beauty.claim_professional_alert_emails()'::regprocedure) INTO ddl;
 ddl:=replace(ddl,'AND beauty.arrival_notice_current(i.id) AND beauty.waitlist_notice_current(i.id)','AND beauty.arrival_notice_current(i.id) AND beauty.waitlist_notice_current(i.id) AND (i.kind<>''waitlist_available'' OR coalesce((SELECT p.email_enabled FROM beauty.customer_waitlist_preferences p WHERE p.customer_id=i.user_id),true))');EXECUTE ddl;
 SELECT pg_get_functiondef('beauty.claim_push_deliveries()'::regprocedure) INTO ddl;
 IF strpos(ddl,'AND beauty.waitlist_notice_current(d.notification_id)')=0 THEN RAISE EXCEPTION 'WAITLIST_PUSH_CLAIM_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'AND beauty.waitlist_notice_current(d.notification_id)','AND beauty.waitlist_notice_current(d.notification_id) AND NOT EXISTS(SELECT 1 FROM beauty.in_app_notifications i JOIN beauty.customer_waitlist_preferences p ON p.customer_id=i.user_id WHERE i.id=d.notification_id AND i.kind=''waitlist_available'' AND NOT p.push_enabled)');EXECUTE ddl;
END $$;
CREATE FUNCTION beauty.my_waitlist_reservations() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; BEGIN
 SELECT pp.id INTO pro FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL;
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN(SELECT coalesce(jsonb_agg(jsonb_build_object('id',h.id,'startsAt',h.starts_at,'expiresAt',h.expires_at,'customerName',w.customer_name) ORDER BY h.starts_at),'[]') FROM beauty.waitlist_slot_holds h JOIN beauty.waitlist_offers f ON f.id=h.offer_id JOIN beauty.waitlist_requests w ON w.id=f.request_id WHERE h.professional_id=pro AND h.status='held' AND h.expires_at>now() AND w.status='waiting');
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_booking_ops;
ALTER FUNCTION beauty.my_waitlist_reservations() OWNER TO beauty_booking_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_booking_ops;
REVOKE ALL ON FUNCTION beauty.my_waitlist_reservations() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_waitlist_reservations() TO beauty_app;
-- Read-only policy protection measure: reviewed loss capped by genuine retained
-- professional journal proceeds. Pending reviews/disputes are not protected income.
GRANT SELECT(booking_id,loss_pence,status) ON beauty.booking_retention_reviews TO beauty_financial_worker;
CREATE POLICY finance_retention_measure ON beauty.booking_retention_reviews FOR SELECT TO beauty_financial_worker USING(true);
CREATE FUNCTION beauty.my_reviewed_retained_proceeds(first_date date,last_date date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; result jsonb; BEGIN
 SELECT pp.id INTO pro FROM beauty.professional_profiles pp JOIN beauty.users u ON u.id=pp.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL;
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF first_date IS NULL OR last_date IS NULL OR last_date<first_date OR last_date-first_date>366 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 WITH reviewed AS(SELECT b.id,least(r.loss_pence,b.deposit_pence,greatest(0,coalesce(p.captured_pence,0)-coalesce(p.refunded_pence,0))) AS allowed,r.status,
 EXISTS(SELECT 1 FROM beauty.booking_disputes d WHERE d.booking_id=b.id AND d.status NOT IN('won','warning_closed')) AS disputed,
 coalesce((SELECT sum(CASE WHEN a.normal_balance='credit' THEN -e.amount_pence ELSE e.amount_pence END) FROM beauty.financial_ledger_entries e JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id JOIN beauty.financial_ledger_transactions t ON t.id=e.transaction_id WHERE a.professional_id=pro AND a.code IN('professional_pending','professional_available','professional_reserved','professional_disputed') AND t.kind IN('payment','proceeds_pending','refund','chargeback') AND ((t.reference_type='booking' AND t.reference_id=b.id) OR t.metadata->>'bookingId'=b.id::text)),0) AS retained
 FROM beauty.bookings b JOIN beauty.booking_retention_reviews r ON r.booking_id=b.id LEFT JOIN beauty.payments p ON p.booking_id=b.id WHERE b.professional_id=pro AND b.status IN('cancelled','no_show') AND (b.starts_at AT TIME ZONE 'Europe/London')::date BETWEEN first_date AND last_date)
 SELECT jsonb_build_object('reviewedRetainedProceedsPence',coalesce(sum(least(allowed,greatest(0,retained))) FILTER(WHERE status='approved' AND NOT disputed),0),'approvedBookings',count(*) FILTER(WHERE status='approved' AND NOT disputed),'pendingReviewBookings',count(*) FILTER(WHERE status='pending'),'disputedBookings',count(*) FILTER(WHERE disputed)) INTO result FROM reviewed;
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_financial_worker;
ALTER FUNCTION beauty.my_reviewed_retained_proceeds(date,date) OWNER TO beauty_financial_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_financial_worker;
REVOKE ALL ON FUNCTION beauty.my_reviewed_retained_proceeds(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_reviewed_retained_proceeds(date,date) TO beauty_app;
-- A recent completed visit invalidates a previously queued rebooking notice.
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.waitlist_notice_current(uuid)'::regprocedure) INTO ddl;
 IF strpos(ddl,'AND pref.enabled')=0 THEN RAISE EXCEPTION 'REBOOKING_FRESHNESS_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'AND pref.enabled','AND pref.enabled AND NOT EXISTS(SELECT 1 FROM beauty.bookings recent WHERE recent.professional_id=pref.professional_id AND recent.customer_id=pref.customer_id AND recent.status=''completed'' AND recent.completed_at+pref.interval_days*interval ''1 day''>now())');EXECUTE ddl;
END $$;

CREATE INDEX capacity_owner_freshness ON beauty.professional_capacity_observations(professional_id,verified_through DESC);
