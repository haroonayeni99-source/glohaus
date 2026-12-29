-- Platform-approved lower-risk trainers may publish their own attendance
-- courses. Accreditation and monetary activation are independent decisions.
CREATE FUNCTION beauty.academy_publish_own_course(target uuid,expected_revision integer,partners boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); c beauty.academy_courses; t beauty.academy_trainers;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('academy-schedule',0));
 SELECT * INTO t FROM beauty.academy_trainers WHERE user_id=actor AND status='verified'
  AND (verified_until IS NULL OR verified_until>now()) AND (kind='trainer' OR partners IS TRUE) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM beauty.academy_courses WHERE id=target AND trainer_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF c.revision IS DISTINCT FROM expected_revision THEN RAISE EXCEPTION 'REVISION_CONFLICT' USING ERRCODE='40001';END IF;
 IF c.status<>'draft' OR c.starts_at<=now()+interval '35 minutes'
  OR (t.verified_until IS NOT NULL AND t.verified_until<=c.ends_at)
  OR c.qualification<>'attendance' OR c.accreditation IS NOT NULL
  OR length(trim(c.learning_outcomes))<10 OR length(trim(c.cancellation_terms))<10
  OR EXISTS(SELECT FROM beauty.academy_courses other WHERE other.trainer_id=actor AND other.id<>target AND other.status='published'
   AND beauty.academy_schedules_overlap(other.id,c.sessions,c.starts_at,c.ends_at))
 THEN RAISE EXCEPTION 'PUBLICATION_REQUIREMENTS' USING ERRCODE='22023';END IF;
 IF t.kind='partner' AND NOT EXISTS(SELECT FROM beauty.academy_instructors i WHERE i.id=c.instructor_id AND i.organisation_id=actor
  AND i.status='verified' AND i.verified_until>c.ends_at) THEN
  RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501';END IF;
 UPDATE beauty.academy_courses SET status='published',revision=revision+1 WHERE id=target;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'publishOwnCourse',target,'Published own lower-risk attendance course');
 RETURN target;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_publish_own_course(uuid,integer,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
-- Keep all other operations behind the existing independent checks.
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_publication_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_publication_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p->>'action'='publishCourse' THEN RETURN beauty.academy_publish_own_course((p->>'id')::uuid,(p->>'revision')::integer,partners);END IF;
 RETURN beauty.academy_manage_publication_base(p,partners,klarna);
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;
