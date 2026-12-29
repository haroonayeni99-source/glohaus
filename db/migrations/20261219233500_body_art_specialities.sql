-- Separate professional specialities. No new marketplace, automatic approvals or service reclassification.
SET LOCAL lock_timeout='5s';
ALTER TABLE beauty.regulatory_categories DROP CONSTRAINT regulatory_categories_kind_check,
 ADD CONSTRAINT regulatory_categories_kind_check CHECK(kind IN('dentistry','tattoo','piercing'));
INSERT INTO beauty.platform_categories(name,slug,taxonomy_key,active,sort_order,description)
VALUES ('Body Piercing','body-piercing','body-piercing',false,200,'Studio only. GLOHAUS requires verified adults aged 18 or over, a further ID check at the appointment and current provider and premises clearance.');
INSERT INTO beauty.regulatory_categories SELECT id,'piercing' FROM beauty.platform_categories WHERE taxonomy_key='body-piercing';
INSERT INTO beauty.specialities(category_id,name,slug)
 SELECT category_id,'Body Piercing','body-piercing' FROM beauty.regulatory_categories WHERE kind='piercing';
INSERT INTO beauty.service_templates(speciality_id,name,slug,suggested_duration_minutes)
 SELECT id,'Body piercing consultation','body-piercing-consultation',30 FROM beauty.specialities WHERE slug='body-piercing';
UPDATE beauty.specialities SET name='Tattoo Artistry',
 description='Studio only. Verified adults aged 18 or over. Bring photo ID for a further check at your appointment.'
 WHERE slug='tattoos-services' AND category_id IN(SELECT category_id FROM beauty.regulatory_categories WHERE kind='tattoo');

-- All ordinary reads retain existing behaviour. Body art requires both deployment clearance
-- and public release in addition to the separate Owner decision to open the category.
CREATE FUNCTION beauty.speciality_released(cat uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT NOT EXISTS (
  SELECT 1 FROM beauty.regulatory_categories r WHERE r.category_id=cat AND r.kind IN ('tattoo','piercing')
  AND (current_setting('app.regulated_specialties_approved',true) IS DISTINCT FROM 'true'
   OR NOT EXISTS(SELECT 1 FROM beauty.feature_release_settings f WHERE f.mode='public'
    AND f.feature=CASE r.kind WHEN 'tattoo' THEN 'tattoo-artistry' ELSE 'body-piercing' END))
 )
$$;
REVOKE ALL ON FUNCTION beauty.speciality_released(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.speciality_released(uuid) TO beauty_app,beauty_catalog,beauty_booking_ops;

CREATE OR REPLACE FUNCTION beauty.protect_regulatory_category() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM beauty.regulatory_categories WHERE category_id=OLD.id) THEN
  PERFORM beauty.require_owner();
  IF NEW.active AND NOT OLD.active AND NOT beauty.speciality_released(OLD.id) THEN
   RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION beauty.regulatory_service_allowed(target_professional uuid,target_category uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM beauty.regulatory_categories WHERE category_id=target_category) THEN true ELSE EXISTS(
  SELECT 1 FROM beauty.professional_regulatory_clearances r JOIN beauty.regulatory_categories g ON g.category_id=r.category_id
  JOIN beauty.platform_categories c ON c.id=r.category_id JOIN beauty.professional_trust_status p ON p.professional_id=r.professional_id
  JOIN beauty.professional_profiles profile ON profile.id=p.professional_id
  WHERE r.professional_id=target_professional AND r.category_id=target_category AND c.active AND r.status='approved' AND r.valid_until>now()
  AND p.verification_status='verified' AND CASE WHEN g.kind='dentistry' THEN r.dentist_confirmed
   ELSE beauty.speciality_released(target_category) AND p.standing_status='good' AND NOT profile.travels_to_you AND length(trim(profile.location_details))>0 END
 ) END
$$;

-- Never silently transfer premises checks to a different location or a mobile business.
CREATE FUNCTION beauty.invalidate_studio_clearance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE beauty.professional_regulatory_clearances r SET status='revoked',updated_at=now(),
   review_reason='Studio details changed. New premises review required.'
 FROM beauty.regulatory_categories g WHERE g.category_id=r.category_id AND g.kind IN ('tattoo','piercing')
 AND r.professional_id=NEW.id AND r.status='approved';
 RETURN NEW;
END $$;
CREATE TRIGGER invalidate_studio_clearance AFTER UPDATE OF city,location_details,travels_to_you ON beauty.professional_profiles
 FOR EACH ROW WHEN ((OLD.city,OLD.location_details,OLD.travels_to_you) IS DISTINCT FROM (NEW.city,NEW.location_details,NEW.travels_to_you))
 EXECUTE FUNCTION beauty.invalidate_studio_clearance();

-- Obvious regulated services may not be published as ordinary services or add-ons.
CREATE FUNCTION beauty.check_body_art_name() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE cat uuid; label text; category_kind text;
BEGIN
 IF NOT NEW.active THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='services' THEN
  IF NEW.publication_status<>'published' THEN RETURN NEW; END IF;
  cat:=NEW.category_id;
  label:=concat_ws(' ',NEW.name,NEW.category,(SELECT string_agg(o.name,' ') FROM beauty.service_options o WHERE o.service_id=NEW.id AND o.active));
 ELSE
  SELECT category_id INTO cat FROM beauty.services WHERE id=NEW.service_id FOR SHARE;
  label:=NEW.name;
 END IF;
 SELECT kind INTO category_kind FROM beauty.regulatory_categories WHERE category_id=cat;
 IF (label ~* '\mtattoo(s|ing|ist|ists)?\M' AND category_kind IS DISTINCT FROM 'tattoo')
 OR (label ~* '\mpierc(e|er|ers|ing|ings)\M' AND category_kind IS DISTINCT FROM 'piercing')
 THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_body_art_name BEFORE INSERT OR UPDATE OF name,category,category_id,active,publication_status ON beauty.services FOR EACH ROW EXECUTE FUNCTION beauty.check_body_art_name();
CREATE TRIGGER zz_body_art_option BEFORE INSERT OR UPDATE OF name,service_id,active ON beauty.service_options FOR EACH ROW EXECUTE FUNCTION beauty.check_body_art_name();

-- Only keep the result of a manual photo-ID review, never DOB or document images.
CREATE TABLE beauty.body_art_adult_reviews(
 customer_id uuid PRIMARY KEY REFERENCES beauty.users(id) ON DELETE CASCADE,
 reviewed_by uuid NOT NULL REFERENCES beauty.users(id),
 valid_until timestamptz NOT NULL
);
ALTER TABLE beauty.body_art_adult_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.body_art_adult_reviews FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.body_art_adult_reviews FROM PUBLIC,anon,authenticated,beauty_app,beauty_catalog;
CREATE INDEX body_art_reviewer_idx ON beauty.body_art_adult_reviews(reviewed_by);
CREATE FUNCTION beauty.owner_review_body_art_age(customer uuid,verified boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner();
BEGIN
 IF verified IS NULL OR actor=customer THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF verified THEN
  IF NOT EXISTS(SELECT 1 FROM beauty.users u JOIN beauty.user_roles r ON u.id=r.user_id WHERE u.id=customer AND u.status='active' AND u.deleted_at IS NULL AND r.role='customer')
  THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
  INSERT INTO beauty.body_art_adult_reviews VALUES(customer,actor,now()+interval '1 year')
   ON CONFLICT(customer_id) DO UPDATE SET valid_until=excluded.valid_until,reviewed_by=excluded.reviewed_by;
 ELSE
  DELETE FROM beauty.body_art_adult_reviews WHERE customer_id=customer;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='22023'; END IF;
 END IF;
 PERFORM beauty.write_admin_audit(actor,'owner','regulatory.age',customer,'user',customer,
   CASE WHEN verified THEN 'Photo ID checked for adult eligibility.' ELSE 'Adult eligibility withdrawn.' END,jsonb_build_object('verified',verified));
END $$;
REVOKE ALL ON FUNCTION beauty.owner_review_body_art_age(uuid,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.owner_review_body_art_age(uuid,boolean) TO beauty_app;
CREATE FUNCTION beauty.check_body_art_customer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM beauty.services s JOIN beauty.regulatory_categories r ON r.category_id=s.category_id WHERE s.id=NEW.service_id AND r.kind IN ('tattoo','piercing')) THEN
  PERFORM 1 FROM beauty.body_art_adult_reviews WHERE customer_id=NEW.customer_id AND valid_until>now() AND valid_until>=NEW.ends_at FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER aab_body_art_customer BEFORE INSERT OR UPDATE OF starts_at,ends_at,service_id,customer_id ON beauty.bookings FOR EACH ROW EXECUTE FUNCTION beauty.check_body_art_customer();
REVOKE ALL ON FUNCTION beauty.check_body_art_customer(),beauty.invalidate_studio_clearance(),beauty.check_body_art_name() FROM PUBLIC,anon,authenticated,beauty_app;

CREATE OR REPLACE VIEW beauty.public_professional_specialities WITH(security_barrier=true) AS
 SELECT ps.professional_id,s.id AS speciality_id,s.name,s.slug,s.category_id,c.name AS category_name,ps.is_primary
 FROM beauty.professional_specialities ps JOIN beauty.specialities s ON s.id=ps.speciality_id JOIN beauty.platform_categories c ON c.id=s.category_id
 WHERE s.active AND s.merged_into_id IS NULL AND c.active AND beauty.regulatory_service_allowed(ps.professional_id,c.id);
CREATE OR REPLACE VIEW beauty.public_service_options WITH(security_barrier=true) AS
 SELECT o.id,o.service_id,o.kind,o.name,o.price_pence,o.duration_minutes,o.active,o.sort_order,o.attributes
 FROM beauty.service_options o JOIN beauty.services s ON s.id=o.service_id WHERE o.active AND beauty.regulatory_service_allowed(s.professional_id,s.category_id);
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('beauty.taxonomy_catalog(boolean)'::regprocedure);
 IF regexp_count(definition,'c.active AND NOT c.legacy_only')<>3 THEN RAISE EXCEPTION 'Review taxonomy visibility predicates'; END IF;
 EXECUTE replace(definition,'c.active AND NOT c.legacy_only','c.active AND NOT c.legacy_only AND beauty.speciality_released(c.id)');
END $$;

CREATE FUNCTION beauty.check_studio_clearance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.status='approved' AND EXISTS (SELECT 1 FROM beauty.regulatory_categories WHERE category_id=NEW.category_id AND kind IN ('tattoo','piercing')) THEN
  PERFORM 1 FROM beauty.professional_profiles WHERE id=NEW.professional_id AND NOT travels_to_you AND length(trim(location_details))>0 FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_studio_clearance BEFORE INSERT OR UPDATE ON beauty.professional_regulatory_clearances FOR EACH ROW EXECUTE FUNCTION beauty.check_studio_clearance();
REVOKE ALL ON FUNCTION beauty.check_studio_clearance() FROM PUBLIC,anon,authenticated,beauty_app;
