-- Private professional contacts are separate from platform accounts. Imports do
-- not grant marketing consent, create customers, change fees or contact anyone.
CREATE TABLE beauty.professional_contacts (
 id uuid PRIMARY KEY,professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),email text NOT NULL DEFAULT '' CHECK(length(email)<=254),
 phone text NOT NULL DEFAULT '' CHECK(length(phone)<=40),note text NOT NULL DEFAULT '' CHECK(length(note)<=4000),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),archived boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX professional_contacts_owner ON beauty.professional_contacts(professional_id,archived,name);
CREATE UNIQUE INDEX professional_contacts_email ON beauty.professional_contacts(professional_id,lower(email)) WHERE email<>'' AND NOT archived;
ALTER TABLE beauty.professional_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_contacts FORCE ROW LEVEL SECURITY;
CREATE POLICY professional_contacts_owner ON beauty.professional_contacts TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id))
 WITH CHECK(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
GRANT SELECT,INSERT ON beauty.professional_contacts TO beauty_app;
GRANT UPDATE(name,email,phone,note,version,archived,updated_at) ON beauty.professional_contacts TO beauty_app;

CREATE TABLE beauty.professional_waitlist_settings (
 professional_id uuid PRIMARY KEY REFERENCES beauty.professional_profiles(id),
 mode text NOT NULL DEFAULT 'both' CHECK(mode IN('automatic','manual','both')),
 offer_minutes integer NOT NULL DEFAULT 30 CHECK(offer_minutes IN(15,30,60,120))
);
ALTER TABLE beauty.professional_waitlist_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.professional_waitlist_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY waitlist_settings_owner ON beauty.professional_waitlist_settings TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id))
 WITH CHECK(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
GRANT SELECT,INSERT,UPDATE ON beauty.professional_waitlist_settings TO beauty_app;
GRANT SELECT ON beauty.professional_waitlist_settings TO beauty_notification_ops;
CREATE POLICY waitlist_settings_worker ON beauty.professional_waitlist_settings FOR SELECT TO beauty_notification_ops USING(true);
ALTER TABLE beauty.waitlist_opportunities ALTER COLUMN booking_id DROP NOT NULL;
ALTER TABLE beauty.waitlist_opportunities ALTER COLUMN original_customer_id DROP NOT NULL;
ALTER TABLE beauty.waitlist_opportunities ADD COLUMN target_request_id uuid REFERENCES beauty.waitlist_requests(id);
ALTER TABLE beauty.waitlist_opportunities ADD COLUMN manual boolean NOT NULL DEFAULT false;

DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.prepare_waitlist_offers(integer,uuid[])'::regprocedure) INTO ddl;
 IF strpos(ddl,'WHERE o.processed_at IS NULL')=0 OR strpos(ddl,'w.customer_id<>opportunity.original_customer_id')=0 OR strpos(ddl,'least(opportunity.starts_at,now()+interval ''30 minutes'')')=0 THEN RAISE EXCEPTION 'WAITLIST_MATCHER_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'WHERE o.processed_at IS NULL','WHERE o.processed_at IS NULL AND (nullif(current_setting(''app.waitlist_opportunity_id'',true),'''') IS NULL OR o.id::text=current_setting(''app.waitlist_opportunity_id'',true)) AND (o.manual OR NOT EXISTS(SELECT 1 FROM beauty.professional_waitlist_settings settings WHERE settings.professional_id=o.professional_id AND settings.mode=''manual''))');
 ddl:=replace(ddl,'w.customer_id<>opportunity.original_customer_id','w.customer_id IS DISTINCT FROM opportunity.original_customer_id AND (opportunity.target_request_id IS NULL OR w.id=opportunity.target_request_id)');
 ddl:=replace(ddl,'least(opportunity.starts_at,now()+interval ''30 minutes'')','least(opportunity.starts_at,now()+coalesce((SELECT offer_minutes FROM beauty.professional_waitlist_settings WHERE professional_id=opportunity.professional_id),30)*interval ''1 minute'')');
 EXECUTE ddl;
END $$;
CREATE FUNCTION beauty.offer_my_waitlist_slot(target uuid,slot timestamptz) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; request beauty.waitlist_requests; opportunity uuid; duration integer; BEGIN
 SELECT p.id INTO pro FROM beauty.professional_profiles p WHERE p.user_id=beauty.notification_actor();
 SELECT * INTO request FROM beauty.waitlist_requests w WHERE w.id=target AND w.professional_id=pro AND w.status='waiting' FOR UPDATE;
 IF pro IS NULL OR request.id IS NULL OR slot<=now()+interval '30 minutes' OR NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pro=ANY(r.test_professionals)) OR EXISTS(SELECT 1 FROM beauty.professional_waitlist_settings s WHERE s.professional_id=pro AND s.mode='automatic') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT s.duration_minutes INTO duration FROM beauty.waitlist_public_service(request.service_id) s;
 IF duration IS NULL OR (slot AT TIME ZONE 'Europe/London')::date NOT BETWEEN request.from_date AND request.until_date THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(pro::text,0));
 IF EXISTS(SELECT 1 FROM beauty.booking_busy(pro,slot,slot+duration*interval '1 minute')) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM beauty.waitlist_opportunities o WHERE o.target_request_id=target AND o.starts_at=slot AND o.created_at>now()-interval '30 minutes') THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.waitlist_opportunities(service_id,professional_id,starts_at,ends_at,target_request_id,manual) VALUES(request.service_id,pro,slot,slot+duration*interval '1 minute',target,true) RETURNING id INTO opportunity;
 PERFORM set_config('app.waitlist_opportunity_id',opportunity::text,true);
 PERFORM beauty.prepare_waitlist_offers(20,ARRAY[pro]);
 PERFORM set_config('app.waitlist_opportunity_id','',true);
 IF NOT EXISTS(SELECT 1 FROM beauty.waitlist_offers f WHERE f.opportunity_id=opportunity) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 RETURN opportunity;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.offer_my_waitlist_slot(uuid,timestamptz) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.offer_my_waitlist_slot(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.offer_my_waitlist_slot(uuid,timestamptz) TO beauty_app;

CREATE TABLE beauty.business_booking_sources (
 booking_id uuid PRIMARY KEY REFERENCES beauty.bookings(id),professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 customer_id uuid NOT NULL REFERENCES beauty.users(id),channel text NOT NULL CHECK(channel IN('instagram','tiktok','whatsapp','facebook','qr','direct','waiting_list','other')),
 offer_id uuid REFERENCES beauty.waitlist_offers(id),consented_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE beauty.business_booking_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.business_booking_sources FORCE ROW LEVEL SECURITY;
CREATE POLICY business_sources_participant ON beauty.business_booking_sources FOR SELECT TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id) OR EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=customer_id AND u.auth_id=beauty.auth_id() AND u.status='active'));
GRANT SELECT ON beauty.business_booking_sources TO beauty_app;
GRANT SELECT,INSERT ON beauty.business_booking_sources TO beauty_notification_ops;
CREATE POLICY business_sources_worker ON beauty.business_booking_sources TO beauty_notification_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.record_my_booking_source(target uuid,source text,offer uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid:=beauty.customer_notification_actor(); b beauty.bookings; BEGIN
 SELECT * INTO b FROM beauty.bookings WHERE id=target AND customer_id=uid;
 IF b.id IS NULL OR NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR b.professional_id=ANY(r.test_professionals)) OR source NOT IN('instagram','tiktok','whatsapp','facebook','qr','direct','waiting_list','other') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF offer IS NOT NULL THEN
  IF source<>'waiting_list' OR NOT EXISTS(SELECT 1 FROM beauty.waitlist_offers f JOIN beauty.waitlist_requests w ON w.id=f.request_id WHERE f.id=offer AND w.customer_id=uid AND w.professional_id=b.professional_id AND w.service_id=b.service_id AND f.starts_at=b.starts_at AND f.expires_at>now()) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 ELSIF source='waiting_list' THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.business_booking_sources(booking_id,professional_id,customer_id,channel,offer_id) VALUES(target,b.professional_id,uid,source,offer) ON CONFLICT(booking_id) DO NOTHING;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.record_my_booking_source(uuid,text,uuid) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.record_my_booking_source(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.record_my_booking_source(uuid,text,uuid) TO beauty_app;

-- Extend the existing owner-checked financial read model with recorded quote
-- components and journal references; no new grants on financial tables.
DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.my_business_statement(date,date)'::regprocedure) INTO ddl;
 IF strpos(ddl,'''serviceValuePence'',b.price_pence')=0 OR strpos(ddl,'''kind'',t.kind')=0 THEN RAISE EXCEPTION 'BUSINESS_STATEMENT_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'''serviceValuePence'',b.price_pence','''serviceValuePence'',b.price_pence,''depositPence'',b.deposit_pence,''payableNowPence'',q.payable_now_pence,''customerTotalPence'',q.customer_total_pence');
 ddl:=replace(ddl,'''kind'',t.kind','''kind'',t.kind,''bookingId'',CASE WHEN t.reference_type=''booking'' THEN t.reference_id ELSE NULL END');
 EXECUTE ddl;
END $$;

DO $$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.my_client_appointment_history(uuid)'::regprocedure) INTO ddl;
 IF strpos(ddl,'SELECT b.id,b.service_id,b.service_name')=0 OR strpos(ddl,'FROM beauty.bookings b LEFT JOIN beauty.booking_preparation')=0 THEN RAISE EXCEPTION 'CLIENT_HISTORY_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'SELECT b.id,b.service_id,b.service_name','SELECT b.id,b.service_id,b.service_name,coalesce(business_pay.captured_pence,0) AS captured_pence,coalesce(business_pay.refunded_pence,0) AS refunded_pence');
 ddl:=replace(ddl,'FROM beauty.bookings b LEFT JOIN beauty.booking_preparation','FROM beauty.bookings b LEFT JOIN beauty.payments business_pay ON business_pay.booking_id=b.id LEFT JOIN beauty.booking_preparation');
 EXECUTE ddl;
END $$;

-- Rebooking reminders require the customer's explicit per-professional opt-in;
-- imported contacts cannot be targeted and professionals cannot opt clients in.
CREATE TABLE beauty.customer_rebooking_preferences (
 customer_id uuid NOT NULL REFERENCES beauty.users(id),professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),
 enabled boolean NOT NULL DEFAULT false,interval_days integer NOT NULL CHECK(interval_days IN(14,28,42,56,84)),
 consented_at timestamptz NOT NULL DEFAULT now(),last_notified_at timestamptz,
 PRIMARY KEY(customer_id,professional_id)
);
ALTER TABLE beauty.customer_rebooking_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.customer_rebooking_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY rebooking_customer ON beauty.customer_rebooking_preferences FOR SELECT TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=customer_id AND u.auth_id=beauty.auth_id() AND u.status='active'));
GRANT SELECT ON beauty.customer_rebooking_preferences TO beauty_app;
GRANT SELECT,INSERT,UPDATE ON beauty.customer_rebooking_preferences TO beauty_notification_ops;
CREATE POLICY rebooking_worker ON beauty.customer_rebooking_preferences TO beauty_notification_ops USING(true) WITH CHECK(true);
CREATE FUNCTION beauty.set_my_rebooking_preference(pro uuid,opt_in boolean,days integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid:=beauty.customer_notification_actor(); BEGIN
 IF days NOT IN(14,28,42,56,84) OR opt_in IS NULL OR NOT EXISTS(SELECT 1 FROM beauty.bookings b WHERE b.professional_id=pro AND b.customer_id=uid AND b.status='completed') OR (opt_in AND NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pro=ANY(r.test_professionals))) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 INSERT INTO beauty.customer_rebooking_preferences(customer_id,professional_id,enabled,interval_days) VALUES(uid,pro,opt_in,days)
 ON CONFLICT(customer_id,professional_id) DO UPDATE SET enabled=excluded.enabled,interval_days=excluded.interval_days,consented_at=now();
 IF NOT opt_in THEN
 UPDATE beauty.notification_outbox n SET delivery_status='suppressed',last_error='REBOOKING_OPTED_OUT',claimed_until=NULL FROM beauty.in_app_notifications i
 WHERE i.id=n.notification_id AND i.user_id=uid AND i.event_key LIKE 'rebooking:'||pro||':%' AND n.sent_at IS NULL AND (n.claimed_until IS NULL OR n.claimed_until<now());
 UPDATE beauty.push_deliveries d SET status='skipped',last_error='REBOOKING_OPTED_OUT',claimed_until=NULL FROM beauty.in_app_notifications i
 WHERE i.id=d.notification_id AND i.user_id=uid AND i.event_key LIKE 'rebooking:'||pro||':%' AND d.status='pending' AND (d.claimed_until IS NULL OR d.claimed_until<now());
 END IF;
END $$;
CREATE FUNCTION beauty.prepare_rebooking_reminders(batch_size integer DEFAULT 20,allowed_professionals uuid[] DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p record; notice uuid; total integer:=0; BEGIN
 FOR p IN SELECT pref.*,last_visit.completed_at,last_visit.service_id FROM beauty.customer_rebooking_preferences pref
 JOIN beauty.users u ON u.id=pref.customer_id
 JOIN LATERAL(SELECT b.completed_at,b.service_id FROM beauty.bookings b WHERE b.customer_id=pref.customer_id AND b.professional_id=pref.professional_id AND b.status='completed' AND b.completed_at<=now() ORDER BY b.completed_at DESC LIMIT 1)last_visit ON true
 WHERE pref.enabled AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())
 AND EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pref.professional_id=ANY(r.test_professionals)) AND (allowed_professionals IS NULL OR pref.professional_id=ANY(allowed_professionals))
 AND last_visit.completed_at+pref.interval_days*interval '1 day'<=now() AND (pref.last_notified_at IS NULL OR pref.last_notified_at+pref.interval_days*interval '1 day'<=now())
 AND NOT EXISTS(SELECT 1 FROM beauty.professional_client_blocks b WHERE b.professional_id=pref.professional_id AND b.customer_id=pref.customer_id AND b.blocked)
 AND NOT EXISTS(SELECT 1 FROM beauty.bookings b WHERE b.professional_id=pref.professional_id AND b.customer_id=pref.customer_id AND (b.status='confirmed' AND b.starts_at>now() OR b.status='payment_pending' AND b.hold_expires_at>now()))
 ORDER BY coalesce(pref.last_notified_at,last_visit.completed_at),pref.customer_id LIMIT least(greatest(batch_size,1),50) FOR UPDATE OF pref SKIP LOCKED LOOP
 IF NOT EXISTS(SELECT 1 FROM beauty.waitlist_public_service(p.service_id)) THEN CONTINUE; END IF;
 INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href,event_key)
 SELECT p.customer_id,'promotion','Your optional rebooking reminder','You asked to be reminded when it may be time to book again. Review current services, prices and availability. Manage or stop reminders in your account.','/p/'||s.slug||'?service='||p.service_id||'&via=other','rebooking:'||p.professional_id||':'||gen_random_uuid() FROM beauty.waitlist_public_service(p.service_id)s RETURNING id INTO notice;
 IF notice IS NOT NULL THEN
 IF beauty.notification_allowed(p.customer_id,'promotions','email') THEN INSERT INTO beauty.notification_outbox(kind,recipient_user_id,notification_id,event_reference) VALUES('professional_alert',p.customer_id,notice,notice::text) ON CONFLICT DO NOTHING; END IF;
 IF beauty.notification_allowed(p.customer_id,'promotions','push') THEN INSERT INTO beauty.push_deliveries(notification_id,subscription_id) SELECT notice,s.id FROM beauty.push_subscriptions s WHERE s.user_id=p.customer_id AND s.disabled_at IS NULL ON CONFLICT DO NOTHING; END IF;
 UPDATE beauty.customer_rebooking_preferences SET last_notified_at=now() WHERE customer_id=p.customer_id AND professional_id=p.professional_id;total:=total+1;
 END IF;
 END LOOP;RETURN total;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.set_my_rebooking_preference(uuid,boolean,integer) OWNER TO beauty_notification_ops;
ALTER FUNCTION beauty.prepare_rebooking_reminders(integer,uuid[]) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.set_my_rebooking_preference(uuid,boolean,integer),beauty.prepare_rebooking_reminders(integer,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.set_my_rebooking_preference(uuid,boolean,integer) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.prepare_rebooking_reminders(integer,uuid[]) TO beauty_payment_worker;

-- Recheck optional reminder consent and rollout at email/push claim time as well
-- as enqueue time. Other notification categories retain their existing rules.
DO $guard$ DECLARE ddl text; BEGIN
 SELECT pg_get_functiondef('beauty.waitlist_notice_current(uuid)'::regprocedure) INTO ddl;
 IF strpos(ddl,'WHEN i.kind<>''waitlist_available'' THEN true')=0 THEN RAISE EXCEPTION 'NOTICE_GUARD_REVIEW_REQUIRED'; END IF;
 ddl:=replace(ddl,'WHEN i.kind<>''waitlist_available'' THEN true',$replacement$WHEN i.event_key LIKE 'rebooking:%' THEN EXISTS(
 SELECT 1 FROM beauty.customer_rebooking_preferences pref JOIN beauty.users u ON u.id=pref.customer_id
 WHERE pref.customer_id=i.user_id AND i.event_key LIKE 'rebooking:'||pref.professional_id||':%' AND pref.enabled
 AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())
 AND EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pref.professional_id=ANY(r.test_professionals))
 AND NOT EXISTS(SELECT 1 FROM beauty.professional_client_blocks b WHERE b.professional_id=pref.professional_id AND b.customer_id=pref.customer_id AND b.blocked)
 AND NOT EXISTS(SELECT 1 FROM beauty.bookings b WHERE b.professional_id=pref.professional_id AND b.customer_id=pref.customer_id AND (b.status='confirmed' AND b.starts_at>now() OR b.status='payment_pending' AND b.hold_expires_at>now()))
 ) WHEN i.kind<>'waitlist_available' THEN true$replacement$);
 EXECUTE ddl;
END $guard$;

CREATE FUNCTION beauty.close_my_waitlist_request(target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid; BEGIN
 SELECT p.id INTO pro FROM beauty.professional_profiles p WHERE p.user_id=beauty.notification_actor();
 IF NOT EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR pro=ANY(r.test_professionals)) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 UPDATE beauty.waitlist_requests SET status='expired' WHERE id=target AND professional_id=pro AND status='waiting';
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 -- Existing claim-time guards suppress offers whose request is no longer waiting.
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.close_my_waitlist_request(uuid) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.close_my_waitlist_request(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.close_my_waitlist_request(uuid) TO beauty_app;

CREATE INDEX waitlist_opportunity_target_request ON beauty.waitlist_opportunities(target_request_id) WHERE target_request_id IS NOT NULL;
CREATE INDEX business_sources_professional ON beauty.business_booking_sources(professional_id);
CREATE INDEX business_sources_customer ON beauty.business_booking_sources(customer_id);
CREATE INDEX business_sources_offer ON beauty.business_booking_sources(offer_id) WHERE offer_id IS NOT NULL;
CREATE INDEX rebooking_professional ON beauty.customer_rebooking_preferences(professional_id);
