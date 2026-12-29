-- Additive public presentation; no payment settings, roles or release modes change.
ALTER TABLE beauty.academy_trainers
 ADD COLUMN profile_image_url text CHECK(profile_image_url IS NULL OR (length(profile_image_url)<=1000 AND profile_image_url ~ '^https://[^/@[:space:]]+([/?#]|$)')),
 ADD COLUMN cover_image_url text CHECK(cover_image_url IS NULL OR (length(cover_image_url)<=1000 AND cover_image_url ~ '^https://[^/@[:space:]]+([/?#]|$)')),
 ADD COLUMN description text NOT NULL DEFAULT '' CHECK(length(description)<=2000),
 ADD COLUMN biography text NOT NULL DEFAULT '' CHECK(length(biography)<=2000),
 ADD COLUMN portfolio jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(portfolio)='array' AND jsonb_array_length(portfolio)<=20);
ALTER TABLE beauty.academy_trainers ADD COLUMN verified_qualifications text NOT NULL DEFAULT '' CHECK(length(verified_qualifications)<=1000);
ALTER TABLE beauty.academy_instructors ADD COLUMN biography text NOT NULL DEFAULT '' CHECK(length(biography)<=2000), ADD COLUMN verified_qualifications text NOT NULL DEFAULT '' CHECK(length(verified_qualifications)<=1000);
ALTER TABLE beauty.academy_courses
 ADD COLUMN image_url text CHECK(image_url IS NULL OR (length(image_url)<=1000 AND image_url ~ '^https://[^/@[:space:]]+([/?#]|$)')),
 ADD COLUMN demonstration_url text CHECK(demonstration_url IS NULL OR (length(demonstration_url)<=1000 AND demonstration_url ~ '^https://[^/@[:space:]]+([/?#]|$)'));
ALTER TABLE beauty.academy_courses DROP CONSTRAINT academy_courses_format_check;
ALTER TABLE beauty.academy_courses ADD CONSTRAINT academy_courses_format_check CHECK(format IN ('in_person','online','blended'));

ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_presentation_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_presentation_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); target uuid; item jsonb;
BEGIN
 IF p->>'action'='customise' THEN
  PERFORM 1 FROM beauty.academy_trainers WHERE user_id=actor AND status='verified' AND verified_until>now() AND (kind='trainer' OR partners IS TRUE) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p->'portfolio')<>'array' OR jsonb_array_length(p->'portfolio')>20 OR p->'portfolio' IS NULL THEN
   RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p->'portfolio') LOOP
   IF item->>'type' IS NULL OR item->>'type' NOT IN ('image','video') OR item->>'url' IS NULL OR item->>'url' !~ '^https://[^/@[:space:]]+([/?#]|$)' OR length(item->>'url')>1000 OR length(coalesce(item->>'caption',''))>300 THEN
    RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';
   END IF;
  END LOOP;
  UPDATE beauty.academy_trainers SET name=p->>'name',description=coalesce(p->>'description',''),biography=coalesce(p->>'biography',''),profile_image_url=p->>'profile_image_url',cover_image_url=p->>'cover_image_url',portfolio=p->'portfolio' WHERE user_id=actor;
  INSERT INTO beauty.academy_audit(actor,action,target) VALUES(actor,'customise',actor);
  RETURN actor;
 END IF;
 target:=beauty.academy_manage_presentation_base(p,partners,klarna);
 IF p->>'action' IN ('verify','verifyInstructor') AND p ? 'verified_qualifications' THEN
  -- Base procedure has already required independent Owner MFA and verification checks.
  IF p->>'action'='verify' THEN UPDATE beauty.academy_trainers SET verified_qualifications=CASE WHEN p->>'status'='verified' THEN p->>'verified_qualifications' ELSE '' END WHERE user_id=target;
  ELSE UPDATE beauty.academy_instructors SET verified_qualifications=CASE WHEN p->>'status'='verified' THEN p->>'verified_qualifications' ELSE '' END WHERE id=target; END IF;
 END IF;
 IF p->>'action'='saveInstructor' AND p ? 'biography' THEN UPDATE beauty.academy_instructors SET biography=p->>'biography' WHERE id=target AND organisation_id=actor; END IF;
 IF p->>'action'='save' THEN
  UPDATE beauty.academy_courses SET image_url=CASE WHEN p ? 'image_url' THEN p->>'image_url' ELSE image_url END,
   demonstration_url=CASE WHEN p ? 'demonstration_url' THEN p->>'demonstration_url' ELSE demonstration_url END WHERE id=target AND trainer_id=actor;
 END IF;
 RETURN target;
END $$;

-- Retain the migration-owned SECURITY DEFINER pattern used by the existing
-- private instructor/session wrappers; no new table grants are introduced.
-- Deliberate public projection. Never expose trainer evidence, share codes,
-- learner identities, bookings, messages, financial records or private links.
CREATE FUNCTION beauty.academy_public_catalogue(partners boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH eligible AS MATERIALIZED (
  SELECT c.*,t.name AS trainer_name FROM beauty.academy_courses c
  JOIN beauty.academy_trainers t ON t.user_id=c.trainer_id
  JOIN beauty.users u ON u.id=t.user_id
  WHERE c.status='published' AND c.starts_at>now()+interval '35 minutes'
   AND t.status='verified' AND t.verified_until>c.ends_at
   AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())
   AND (t.kind='trainer' OR (partners IS TRUE AND EXISTS(SELECT FROM beauty.academy_instructors i WHERE i.id=c.instructor_id AND i.organisation_id=t.user_id AND i.status='verified' AND i.verified_until>c.ends_at)))
 ), courses AS (
 SELECT jsonb_build_object('id',c.id,'trainer_id',c.trainer_id,'trainer_name',c.trainer_name,'title',c.title,'description',c.description,'category',c.category,
 'qualification',c.qualification,'accreditation',c.accreditation,'starts_at',c.starts_at,'ends_at',c.ends_at,'sessions',c.sessions,
 'venue',CASE WHEN c.format='online' THEN 'Online' ELSE c.venue END,'capacity',c.capacity,'price_pence',c.price_pence,'deposit_pence',c.deposit_pence,
 'available',greatest(0,c.capacity-(SELECT count(*) FROM beauty.academy_bookings b WHERE b.course_id=c.id AND (b.status='confirmed' OR (b.status='pending' AND b.expires_at>now())))),
 'status',c.status,'revision',c.revision,'level',c.level,'format',c.format,'learning_outcomes',c.learning_outcomes,'requirements',c.requirements,'cancellation_terms',c.cancellation_terms,
 'image_url',c.image_url,'demonstration_url',c.demonstration_url,'instructor', (SELECT jsonb_build_object('name',i.name,'biography',i.biography,'verified_qualifications',i.verified_qualifications) FROM beauty.academy_instructors i WHERE i.id=c.instructor_id AND i.status='verified' AND i.verified_until>c.ends_at)) AS data,c.starts_at FROM eligible c
 ) SELECT jsonb_build_object('courses',coalesce((SELECT jsonb_agg(data ORDER BY starts_at) FROM courses),'[]'),
 'trainers',coalesce((SELECT jsonb_agg(jsonb_build_object('user_id',t.user_id,'kind',t.kind,'name',t.name,'status',t.status,'profile_image_url',t.profile_image_url,'cover_image_url',t.cover_image_url,'description',t.description,'biography',t.biography,'portfolio',t.portfolio,'verified_qualifications',t.verified_qualifications) ORDER BY t.name) FROM beauty.academy_trainers t WHERE EXISTS(SELECT FROM eligible c WHERE c.trainer_id=t.user_id)),'[]'));
$$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean),beauty.academy_public_catalogue(boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean),beauty.academy_public_catalogue(boolean) TO beauty_app;


CREATE FUNCTION beauty.professional_academy_courses(professional uuid,partners boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(course),'[]'::jsonb) FROM jsonb_array_elements(beauty.academy_public_catalogue(partners)->'courses') course
 JOIN beauty.professional_profiles p ON p.user_id=(course->>'trainer_id')::uuid
 WHERE p.id=professional AND p.publication_status='published';
$$;

REVOKE ALL ON FUNCTION beauty.professional_academy_courses(uuid,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.professional_academy_courses(uuid,boolean) TO beauty_app;
