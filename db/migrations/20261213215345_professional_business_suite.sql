-- Additive private business records. No prices, payments, permissions on existing
-- customer data or cancellation/refund rules are changed.
CREATE TABLE beauty.business_suite_rollout (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), enabled boolean NOT NULL DEFAULT false,
 test_professionals uuid[] NOT NULL DEFAULT '{}'::uuid[]
);
INSERT INTO beauty.business_suite_rollout(id) VALUES(true);
ALTER TABLE beauty.business_suite_rollout ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.business_suite_rollout FORCE ROW LEVEL SECURITY;
GRANT SELECT ON beauty.business_suite_rollout TO beauty_notification_ops;
CREATE POLICY business_suite_rollout_worker ON beauty.business_suite_rollout FOR SELECT TO beauty_notification_ops USING(true);

CREATE TABLE beauty.professional_client_notes (
 professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 customer_id uuid NOT NULL REFERENCES beauty.users(id),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=4000),
 version integer NOT NULL DEFAULT 1 CHECK(version>0), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(professional_id,customer_id)
);
ALTER TABLE beauty.professional_client_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_client_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY client_notes_owner ON beauty.professional_client_notes TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id))
 WITH CHECK(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id)
 AND EXISTS(SELECT 1 FROM beauty.bookings b WHERE b.professional_id=professional_client_notes.professional_id AND b.customer_id=professional_client_notes.customer_id AND b.status IN('confirmed','completed','cancelled','no_show')));
GRANT SELECT,INSERT,UPDATE ON beauty.professional_client_notes TO beauty_app;

CREATE TABLE beauty.professional_expenses (
 id uuid PRIMARY KEY, professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 incurred_on date NOT NULL, category text NOT NULL CHECK(category IN('supplies','travel','premises','training','equipment','other')),
 description text NOT NULL CHECK(length(description) BETWEEN 1 AND 200), amount_pence integer NOT NULL CHECK(amount_pence BETWEEN 1 AND 100000000),
 voided boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX professional_expenses_period ON beauty.professional_expenses(professional_id,incurred_on);
ALTER TABLE beauty.professional_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_expenses FORCE ROW LEVEL SECURITY;
CREATE POLICY expenses_owner ON beauty.professional_expenses TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id))
 WITH CHECK(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
GRANT SELECT,INSERT ON beauty.professional_expenses TO beauty_app;
GRANT UPDATE(voided) ON beauty.professional_expenses TO beauty_app;

CREATE TABLE beauty.waitlist_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES beauty.users(id),
 professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id), service_id uuid NOT NULL,
 customer_name text NOT NULL CHECK(length(customer_name) BETWEEN 1 AND 120),
 from_date date NOT NULL, until_date date NOT NULL, start_minute integer NOT NULL DEFAULT 0 CHECK(start_minute BETWEEN 0 AND 1439), end_minute integer NOT NULL DEFAULT 1440 CHECK(end_minute BETWEEN 1 AND 1440),
 status text NOT NULL DEFAULT 'waiting' CHECK(status IN('waiting','withdrawn','fulfilled','expired')), consent_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(service_id,professional_id) REFERENCES beauty.services(id,professional_id),
 CHECK(until_date>=from_date AND until_date-from_date<=90 AND end_minute>start_minute)
);
CREATE UNIQUE INDEX waitlist_active_service ON beauty.waitlist_requests(customer_id,service_id) WHERE status='waiting';
CREATE INDEX waitlist_match ON beauty.waitlist_requests(service_id,from_date,until_date) WHERE status='waiting';
ALTER TABLE beauty.waitlist_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.waitlist_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY waitlist_customer ON beauty.waitlist_requests TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=customer_id AND u.auth_id=beauty.auth_id() AND u.status='active'))
 WITH CHECK(EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=customer_id AND u.auth_id=beauty.auth_id() AND u.status='active'));
CREATE POLICY waitlist_professional_read ON beauty.waitlist_requests FOR SELECT TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
GRANT SELECT ON beauty.waitlist_requests TO beauty_app;
-- Creation is a narrow procedure so consent, identity and availability limits
-- cannot be bypassed using direct table inserts.
-- Evaluate public catalogue predicates under the existing catalogue role;
-- do not grant the notification worker broader catalogue or account privileges.
CREATE FUNCTION beauty.waitlist_public_service(target uuid) RETURNS TABLE(id uuid,professional_id uuid,duration_minutes integer,slug text,hours jsonb) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.id,s.professional_id,s.duration_minutes,p.slug,coalesce((SELECT jsonb_agg(jsonb_build_object('weekday',h.weekday,'start',h.start_minute,'end',h.end_minute)) FROM beauty.public_hours h WHERE h.professional_id=s.professional_id),'[]'::jsonb)
 FROM beauty.public_services s JOIN beauty.public_professionals p ON p.id=s.professional_id WHERE s.id=target
$$;
GRANT CREATE ON SCHEMA beauty TO beauty_catalog;
ALTER FUNCTION beauty.waitlist_public_service(uuid) OWNER TO beauty_catalog;
REVOKE CREATE ON SCHEMA beauty FROM beauty_catalog;
REVOKE ALL ON FUNCTION beauty.waitlist_public_service(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.waitlist_public_service(uuid) TO beauty_notification_ops;
CREATE FUNCTION beauty.join_waitlist(target uuid,first_day date,last_day date,first_minute integer,last_minute integer) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid; pro uuid; display text; result uuid; BEGIN
 SELECT u.id,left(u.display_name,120) INTO uid,display FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id AND r.role='customer' WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 SELECT s.professional_id INTO pro FROM beauty.waitlist_public_service(target) s;
 IF uid IS NULL OR pro IS NULL OR NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pro=ANY(r.test_professionals)) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,91));
 UPDATE beauty.waitlist_requests SET status='expired' WHERE customer_id=uid AND status='waiting' AND until_date<(now() AT TIME ZONE 'Europe/London')::date;
 IF first_day<(now() AT TIME ZONE 'Europe/London')::date OR last_day>(now() AT TIME ZONE 'Europe/London')::date+90 OR last_day<first_day OR first_minute<0 OR last_minute>1440 OR first_minute>=last_minute
 OR EXISTS(SELECT 1 FROM beauty.professional_client_blocks b WHERE b.professional_id=pro AND b.customer_id=uid AND b.blocked)
 OR ((SELECT count(*) FROM beauty.waitlist_requests w WHERE w.customer_id=uid AND w.status='waiting')>=10 AND NOT EXISTS(SELECT 1 FROM beauty.waitlist_requests w WHERE w.customer_id=uid AND w.service_id=target AND w.status='waiting')) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.waitlist_requests(customer_id,professional_id,service_id,customer_name,from_date,until_date,start_minute,end_minute)
 VALUES(uid,pro,target,coalesce(nullif(display,''),'Client'),first_day,last_day,first_minute,last_minute)
 ON CONFLICT(customer_id,service_id) WHERE status='waiting' DO UPDATE SET from_date=excluded.from_date,until_date=excluded.until_date,start_minute=excluded.start_minute,end_minute=excluded.end_minute,consent_at=now() RETURNING id INTO result;
 RETURN result;
END $$;
CREATE FUNCTION beauty.withdraw_waitlist(target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 UPDATE beauty.waitlist_requests w SET status=CASE WHEN w.status='waiting' THEN 'withdrawn' ELSE w.status END WHERE w.id=target AND EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=w.customer_id AND u.auth_id=beauty.auth_id() AND u.status='active');
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 UPDATE beauty.notification_outbox n SET delivery_status='suppressed',last_error='WAITLIST_WITHDRAWN',claimed_until=NULL
 FROM beauty.in_app_notifications i JOIN beauty.waitlist_offers f ON i.event_key='waitlist:'||f.id
 WHERE n.notification_id=i.id AND f.request_id=target AND n.sent_at IS NULL AND (n.claimed_until IS NULL OR n.claimed_until<now());
 UPDATE beauty.push_deliveries d SET status='skipped',last_error='WAITLIST_WITHDRAWN',claimed_until=NULL
 FROM beauty.in_app_notifications i JOIN beauty.waitlist_offers f ON i.event_key='waitlist:'||f.id
 WHERE d.notification_id=i.id AND f.request_id=target AND d.status='pending' AND (d.claimed_until IS NULL OR d.claimed_until<now());
END $$;

CREATE TABLE beauty.waitlist_opportunities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid NOT NULL REFERENCES beauty.bookings(id), service_id uuid NOT NULL REFERENCES beauty.services(id), professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, original_customer_id uuid NOT NULL REFERENCES beauty.users(id), processed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX waitlist_opportunities_due ON beauty.waitlist_opportunities(created_at) WHERE processed_at IS NULL;
CREATE TABLE beauty.waitlist_offers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL REFERENCES beauty.waitlist_requests(id), opportunity_id uuid NOT NULL REFERENCES beauty.waitlist_opportunities(id),
 starts_at timestamptz NOT NULL, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(request_id,opportunity_id)
);
ALTER TABLE beauty.waitlist_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.waitlist_opportunities FORCE ROW LEVEL SECURITY;
ALTER TABLE beauty.waitlist_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.waitlist_offers FORCE ROW LEVEL SECURITY;
CREATE POLICY waitlist_offers_customer ON beauty.waitlist_offers FOR SELECT TO beauty_app USING(EXISTS(SELECT 1 FROM beauty.waitlist_requests w JOIN beauty.users u ON u.id=w.customer_id WHERE w.id=request_id AND u.auth_id=beauty.auth_id() AND u.status='active'));
GRANT SELECT ON beauty.waitlist_offers TO beauty_app;

-- Reuse the existing narrowly scoped internal notification operator.
GRANT SELECT,INSERT,UPDATE ON beauty.waitlist_requests,beauty.waitlist_opportunities,beauty.waitlist_offers TO beauty_notification_ops;
CREATE POLICY waitlist_requests_worker ON beauty.waitlist_requests TO beauty_notification_ops USING(true) WITH CHECK(true);
CREATE POLICY waitlist_opportunities_worker ON beauty.waitlist_opportunities TO beauty_notification_ops USING(true) WITH CHECK(true);
CREATE POLICY waitlist_offers_worker ON beauty.waitlist_offers TO beauty_notification_ops USING(true) WITH CHECK(true);
GRANT SELECT ON beauty.professional_client_blocks TO beauty_notification_ops;
CREATE POLICY waitlist_blocks_worker ON beauty.professional_client_blocks FOR SELECT TO beauty_notification_ops USING(true);
GRANT EXECUTE ON FUNCTION beauty.booking_busy(uuid,timestamptz,timestamptz) TO beauty_notification_ops;
CREATE FUNCTION beauty.queue_waitlist_opportunity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR NEW.professional_id=ANY(r.test_professionals)) THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.status='confirmed' AND OLD.starts_at>now() AND (NEW.status='cancelled' OR (NEW.status='confirmed' AND NEW.starts_at<>OLD.starts_at)) THEN
  INSERT INTO beauty.waitlist_opportunities(booking_id,service_id,professional_id,starts_at,ends_at,original_customer_id) VALUES(OLD.id,OLD.service_id,OLD.professional_id,OLD.starts_at,OLD.ends_at,OLD.customer_id) ON CONFLICT DO NOTHING;
 END IF;
 IF NEW.status='confirmed' AND (TG_OP='INSERT' OR OLD.status<>'confirmed' OR NEW.starts_at<>OLD.starts_at) THEN
  UPDATE beauty.waitlist_requests w SET status='fulfilled' WHERE w.customer_id=NEW.customer_id AND w.professional_id=NEW.professional_id AND w.service_id=NEW.service_id AND w.status='waiting' AND (NEW.starts_at AT TIME ZONE 'Europe/London')::date BETWEEN w.from_date AND w.until_date;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER queue_waitlist_opportunity AFTER INSERT OR UPDATE OF status,starts_at ON beauty.bookings FOR EACH ROW EXECUTE FUNCTION beauty.queue_waitlist_opportunity();

DO $$ DECLARE expression text; BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO expression FROM pg_constraint WHERE conrelid='beauty.in_app_notifications'::regclass AND conname='in_app_notifications_kind_check';
 IF expression IS NULL THEN RAISE EXCEPTION 'NOTIFICATION_CONSTRAINT_MISSING'; END IF;
 ALTER TABLE beauty.in_app_notifications DROP CONSTRAINT in_app_notifications_kind_check;
 EXECUTE format('ALTER TABLE beauty.in_app_notifications ADD CONSTRAINT in_app_notifications_kind_check CHECK ((%s) OR kind=''waitlist_available'')',expression);
END $$;
CREATE OR REPLACE FUNCTION beauty.notification_category(kind text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='booking_confirmed' THEN 'bookings'
 WHEN kind IN('booking_cancelled','booking_policy_update','dispute_opened','refund_requested','arrival_update') THEN 'changes'
 WHEN kind IN('booking_reminder','journey_departure','waitlist_available') THEN 'reminders' WHEN kind IN('customer_message','professional_message') THEN 'messages'
 WHEN kind='review_received' THEN 'reviews' WHEN kind='promotion' THEN 'promotions'
 WHEN kind LIKE 'order_%' THEN 'orders' ELSE 'critical' END
$$;
CREATE FUNCTION beauty.prepare_waitlist_offers(batch_size integer DEFAULT 10,allowed_professionals uuid[] DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE opportunity record; candidate record; offer uuid; notice uuid; total integer:=0; BEGIN
 FOR opportunity IN SELECT o.*,s.duration_minutes,s.slug,s.hours FROM beauty.waitlist_opportunities o JOIN LATERAL beauty.waitlist_public_service(o.service_id) s ON true
 WHERE o.processed_at IS NULL AND EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR o.professional_id=ANY(r.test_professionals)) AND (allowed_professionals IS NULL OR o.professional_id=ANY(allowed_professionals)) ORDER BY o.created_at LIMIT least(greatest(batch_size,1),20) FOR UPDATE OF o SKIP LOCKED LOOP
  IF opportunity.starts_at>now()+interval '30 minutes' AND opportunity.ends_at>=opportunity.starts_at+opportunity.duration_minutes*interval '1 minute'
  AND NOT EXISTS(SELECT 1 FROM beauty.booking_busy(opportunity.professional_id,opportunity.starts_at,opportunity.ends_at))
  AND EXISTS(SELECT 1 FROM jsonb_array_elements(opportunity.hours) h WHERE (h->>'weekday')::integer=extract(dow FROM opportunity.starts_at AT TIME ZONE 'Europe/London') AND (h->>'start')::integer<=extract(hour FROM opportunity.starts_at AT TIME ZONE 'Europe/London')*60+extract(minute FROM opportunity.starts_at AT TIME ZONE 'Europe/London') AND (h->>'end')::integer>=extract(epoch FROM ((opportunity.ends_at AT TIME ZONE 'Europe/London')-date_trunc('day',opportunity.starts_at AT TIME ZONE 'Europe/London')))/60) THEN
   FOR candidate IN SELECT w.* FROM beauty.waitlist_requests w JOIN beauty.users u ON u.id=w.customer_id
   WHERE w.service_id=opportunity.service_id AND w.status='waiting' AND w.customer_id<>opportunity.original_customer_id AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())
   AND (opportunity.starts_at AT TIME ZONE 'Europe/London')::date BETWEEN w.from_date AND w.until_date
   AND w.start_minute<=extract(hour FROM opportunity.starts_at AT TIME ZONE 'Europe/London')*60+extract(minute FROM opportunity.starts_at AT TIME ZONE 'Europe/London')
   AND w.end_minute>=extract(epoch FROM ((opportunity.ends_at AT TIME ZONE 'Europe/London')-date_trunc('day',opportunity.starts_at AT TIME ZONE 'Europe/London')))/60
   AND NOT EXISTS(SELECT 1 FROM beauty.professional_client_blocks b WHERE b.professional_id=w.professional_id AND b.customer_id=w.customer_id AND b.blocked)
   AND (SELECT count(*) FROM beauty.waitlist_offers f WHERE f.request_id=w.id AND f.created_at>now()-interval '1 day')<3
   ORDER BY w.created_at LIMIT 20 FOR UPDATE OF w SKIP LOCKED LOOP
    INSERT INTO beauty.waitlist_offers(request_id,opportunity_id,starts_at,expires_at) VALUES(candidate.id,opportunity.id,opportunity.starts_at,least(opportunity.starts_at,now()+interval '30 minutes')) ON CONFLICT DO NOTHING RETURNING id INTO offer;
    IF offer IS NOT NULL THEN
     INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href,event_key) VALUES(candidate.customer_id,'waitlist_available','An appointment may be available','A matching appointment has opened. Availability is first come, first served. Review the current price and booking policy before paying.','/waiting-list','waitlist:'||offer) ON CONFLICT DO NOTHING RETURNING id INTO notice;
     IF notice IS NOT NULL AND beauty.notification_allowed(candidate.customer_id,'reminders','email') THEN
      INSERT INTO beauty.notification_outbox(kind,recipient_user_id,notification_id,event_reference) VALUES('professional_alert',candidate.customer_id,notice,notice::text) ON CONFLICT DO NOTHING;
     END IF;
     IF notice IS NOT NULL AND beauty.notification_allowed(candidate.customer_id,'reminders','push') THEN
      INSERT INTO beauty.push_deliveries(notification_id,subscription_id) SELECT notice,s.id FROM beauty.push_subscriptions s WHERE s.user_id=candidate.customer_id AND s.disabled_at IS NULL ON CONFLICT DO NOTHING;
     END IF;
     total:=total+1;
    END IF;
   END LOOP;
  END IF;
  UPDATE beauty.waitlist_opportunities SET processed_at=now() WHERE id=opportunity.id;
 END LOOP;
 RETURN total;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.join_waitlist(uuid,date,date,integer,integer) OWNER TO beauty_notification_ops;
ALTER FUNCTION beauty.withdraw_waitlist(uuid) OWNER TO beauty_notification_ops;
ALTER FUNCTION beauty.queue_waitlist_opportunity() OWNER TO beauty_notification_ops;
ALTER FUNCTION beauty.prepare_waitlist_offers(integer,uuid[]) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.join_waitlist(uuid,date,date,integer,integer),beauty.withdraw_waitlist(uuid),beauty.queue_waitlist_opportunity(),beauty.prepare_waitlist_offers(integer,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.join_waitlist(uuid,date,date,integer,integer),beauty.withdraw_waitlist(uuid) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.prepare_waitlist_offers(integer,uuid[]) TO beauty_payment_worker;

-- Read-only financial statement backed by actual payment and journal records.
-- No provider keys, external event IDs, client names or payment credentials leave this procedure.
CREATE FUNCTION beauty.my_business_statement(first_day date,last_day date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; result jsonb; BEGIN
 SELECT p.id INTO pro FROM beauty.professional_profiles p JOIN beauty.users u ON u.id=p.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL;
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF first_day IS NULL OR last_day IS NULL OR last_day<first_day OR last_day-first_day>366 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM beauty.bookings b WHERE b.professional_id=pro AND (b.starts_at AT TIME ZONE 'Europe/London')::date BETWEEN first_day AND last_day)>10000
 OR (SELECT count(*) FROM beauty.financial_ledger_entries e JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id WHERE a.professional_id=pro AND (e.created_at AT TIME ZONE 'Europe/London')::date BETWEEN first_day AND last_day)>10000 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 SELECT jsonb_build_object('bookings',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'service',b.service_name,'startsAt',b.starts_at,'status',b.status,'serviceValuePence',b.price_pence,'capturedPence',coalesce(p.captured_pence,0),'refundedPence',coalesce(p.refunded_pence,0),'customerFeePence',q.customer_platform_fee_pence,'professionalFeePence',q.professional_platform_fee_pence,'processingCostPence',q.professional_processing_cost_pence,'quotedProceedsPence',q.professional_proceeds_pence) ORDER BY b.starts_at,b.id) FROM beauty.bookings b LEFT JOIN beauty.payments p ON p.booking_id=b.id LEFT JOIN beauty.financial_quotes q ON q.booking_id=b.id WHERE b.professional_id=pro AND (b.starts_at AT TIME ZONE 'Europe/London')::date BETWEEN first_day AND last_day),'[]'::jsonb),
 'ledger',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'recordedAt',e.created_at,'kind',t.kind,'account',a.code,'amountPence',CASE WHEN a.normal_balance='credit' THEN -e.amount_pence ELSE e.amount_pence END) ORDER BY e.created_at,e.id) FROM beauty.financial_ledger_entries e JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id JOIN beauty.financial_ledger_transactions t ON t.id=e.transaction_id WHERE a.professional_id=pro AND (e.created_at AT TIME ZONE 'Europe/London')::date BETWEEN first_day AND last_day),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_financial_worker;
ALTER FUNCTION beauty.my_business_statement(date,date) OWNER TO beauty_financial_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_financial_worker;
REVOKE ALL ON FUNCTION beauty.my_business_statement(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_business_statement(date,date) TO beauty_app;

-- Narrow read procedures preserve the existing private preparation-table grants.
CREATE FUNCTION beauty.my_client_appointment_history(target_customer uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; result jsonb; BEGIN
 SELECT p.id INTO pro FROM beauty.professional_profiles p JOIN beauty.users u ON u.id=p.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL;
 IF pro IS NULL OR NOT EXISTS(SELECT 1 FROM beauty.bookings b WHERE b.professional_id=pro AND b.customer_id=target_customer AND b.status IN('confirmed','completed','cancelled','no_show')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.starts_at DESC),'[]'::jsonb) INTO result FROM(SELECT b.id,b.service_id,b.service_name,b.starts_at,b.ends_at,b.status,b.price_pence,b.cancellation_actor,b.cancellation_reason,(bp.consultation_done IS TRUE) AS consultation_done,(bp.patch_test_done IS TRUE) AS patch_test_done FROM beauty.bookings b LEFT JOIN beauty.booking_preparation bp ON bp.booking_id=b.id WHERE b.professional_id=pro AND b.customer_id=target_customer AND b.status IN('confirmed','completed','cancelled','no_show') ORDER BY b.starts_at DESC,b.id LIMIT 100) x;
 RETURN result;
END $$;
CREATE FUNCTION beauty.my_booking_evidence(target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE identity jsonb; BEGIN
 identity:=beauty.policy_booking_actor(target);
 IF NOT (identity->>'professional')::boolean THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('booking',(SELECT jsonb_build_object('id',b.id,'service',b.service_name,'startsAt',b.starts_at,'endsAt',b.ends_at,'status',b.status,'createdAt',b.created_at,'cancelledAt',b.cancelled_at,'cancellationActor',b.cancellation_actor,'cancellationReason',b.cancellation_reason,'completedAt',b.completed_at) FROM beauty.bookings b WHERE b.id=target),
 'terms',(SELECT jsonb_build_object('snapshot',t.snapshot,'acknowledgedAt',t.acknowledged_at,'acknowledgementSource',t.acknowledgement_source,'originalStartsAt',t.original_starts_at,'pricePence',t.price_pence,'depositPence',t.deposit_pence,'pricingVersion',t.pricing_version) FROM beauty.booking_policy_terms t WHERE t.booking_id=target),
 'events',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',e.kind,'details',e.details,'createdAt',e.created_at) ORDER BY e.created_at,e.id) FROM beauty.booking_policy_events e WHERE e.booking_id=target),'[]'::jsonb),
 'payment',(SELECT jsonb_build_object('capturedPence',p.captured_pence,'refundedPence',p.refunded_pence,'status',p.status,'updatedAt',p.updated_at) FROM beauty.payments p WHERE p.booking_id=target));
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_booking_ops;
ALTER FUNCTION beauty.my_client_appointment_history(uuid) OWNER TO beauty_booking_ops;
ALTER FUNCTION beauty.my_booking_evidence(uuid) OWNER TO beauty_booking_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_booking_ops;
REVOKE ALL ON FUNCTION beauty.my_client_appointment_history(uuid),beauty.my_booking_evidence(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.my_client_appointment_history(uuid),beauty.my_booking_evidence(uuid) TO beauty_app;
