-- Protected configuration for the disabled reminder automation; no rollout.
CREATE TABLE beauty.rebooking_service_intervals(service_id uuid PRIMARY KEY REFERENCES beauty.services(id),professional_id uuid NOT NULL REFERENCES beauty.professional_profiles(id),minimum_days integer NOT NULL CHECK(minimum_days BETWEEN 14 AND 180),updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE beauty.rebooking_service_intervals ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.rebooking_service_intervals FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.rebooking_service_intervals FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT SELECT,INSERT,UPDATE,DELETE ON beauty.rebooking_service_intervals TO beauty_notification_ops;
CREATE POLICY rebooking_service_internal ON beauty.rebooking_service_intervals TO beauty_notification_ops USING(true) WITH CHECK(true);
GRANT SELECT(id,professional_id,name,active) ON beauty.services TO beauty_notification_ops;
CREATE POLICY rebooking_service_lookup ON beauty.services FOR SELECT TO beauty_notification_ops USING(true);
CREATE FUNCTION beauty.my_rebooking_automation() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid;BEGIN
 SELECT p.id INTO pro FROM beauty.professional_profiles p JOIN beauty.users u ON u.id=p.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_build_object('paused',paused,'minimum_days',minimum_days) FROM beauty.rebooking_professional_controls WHERE professional_id=pro),'{"paused":true,"minimum_days":28}'::jsonb)||jsonb_build_object('services',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'minimum_days',i.minimum_days) ORDER BY s.name,s.id) FROM beauty.services s LEFT JOIN beauty.rebooking_service_intervals i ON i.service_id=s.id AND i.professional_id=pro WHERE s.professional_id=pro AND s.active),'[]'::jsonb));END $$;
CREATE FUNCTION beauty.set_my_rebooking_service_interval(target uuid,days integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid;BEGIN
 SELECT p.id INTO pro FROM beauty.professional_profiles p JOIN beauty.users u ON u.id=p.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 IF pro IS NULL OR NOT EXISTS(SELECT FROM beauty.services WHERE id=target AND professional_id=pro) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF days IS NOT NULL AND days NOT BETWEEN 14 AND 180 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('rebooking-automation',0));
 IF days IS NULL THEN DELETE FROM beauty.rebooking_service_intervals WHERE service_id=target AND professional_id=pro;
 ELSE INSERT INTO beauty.rebooking_service_intervals(service_id,professional_id,minimum_days) VALUES(target,pro,days) ON CONFLICT(service_id) DO UPDATE SET minimum_days=excluded.minimum_days,updated_at=now();END IF;END $$;
DO $$ DECLARE ddl text;BEGIN
 SELECT pg_get_functiondef('beauty.rebooking_latest_eligible_booking(uuid,uuid)'::regprocedure) INTO ddl;
 IF strpos(ddl,'greatest(pref.interval_days,pro.minimum_days)')=0 THEN RAISE EXCEPTION 'REBOOKING_INTERVAL_REVIEW_REQUIRED';END IF;
 ddl:=replace(ddl,'greatest(pref.interval_days,pro.minimum_days)','greatest(pref.interval_days,coalesce((SELECT i.minimum_days FROM beauty.rebooking_service_intervals i WHERE i.service_id=b.service_id AND i.professional_id=b.professional_id),pro.minimum_days))');EXECUTE ddl;END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.my_rebooking_automation() OWNER TO beauty_notification_ops;
ALTER FUNCTION beauty.set_my_rebooking_service_interval(uuid,integer) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.my_rebooking_automation(),beauty.set_my_rebooking_service_interval(uuid,integer) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.my_rebooking_automation(),beauty.set_my_rebooking_service_interval(uuid,integer) TO beauty_app;
