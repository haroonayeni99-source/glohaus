-- Completed learner feedback, separate from trainer approval/accreditation.
ALTER TABLE beauty.academy_reviews
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN teaching_rating integer CHECK(teaching_rating BETWEEN 1 AND 5),
 ADD COLUMN value_rating integer CHECK(value_rating BETWEEN 1 AND 5),
 ADD COLUMN moderation_status text NOT NULL DEFAULT 'visible' CHECK(moderation_status IN('visible','hidden')),
 ADD COLUMN response_body text CHECK(length(trim(response_body)) BETWEEN 3 AND 1000),
 ADD COLUMN responded_at timestamptz;
CREATE FUNCTION beauty.academy_review_action(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); b beauty.academy_bookings; target uuid:=(p->>'booking_id')::uuid;
BEGIN
 SELECT * INTO b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF p->>'action'='review' THEN
  IF actor<>b.learner_id OR actor=b.trainer_id OR b.status<>'completed' OR b.attendance IS DISTINCT FROM 'attended'
   OR NOT EXISTS(SELECT FROM beauty.academy_courses c WHERE c.id=b.course_id AND c.ends_at<=now()) THEN
   RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
  INSERT INTO beauty.academy_reviews(booking_id,rating,body,teaching_rating,value_rating)
  VALUES(target,(p->>'rating')::integer,p->>'body',(p->>'teaching_rating')::integer,(p->>'value_rating')::integer)
  ON CONFLICT(booking_id) DO UPDATE SET rating=excluded.rating,body=excluded.body,teaching_rating=excluded.teaching_rating,value_rating=excluded.value_rating,updated_at=now();
  UPDATE beauty.academy_bookings SET learner_confirmed_at=coalesce(learner_confirmed_at,now()) WHERE id=target;
 ELSIF p->>'action'='respondReview' THEN
  IF actor<>b.trainer_id OR NOT EXISTS(SELECT FROM beauty.academy_trainers t WHERE t.user_id=actor AND t.status='verified' AND (t.verified_until IS NULL OR t.verified_until>now())) THEN
   RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
  UPDATE beauty.academy_reviews SET response_body=p->>'body',responded_at=now() WHERE booking_id=target;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 ELSIF p->>'action'='moderateReview' THEN
  PERFORM beauty.require_owner();
  IF length(trim(coalesce(p->>'reason','')))<5 OR p->>'status' NOT IN('visible','hidden') THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
  UPDATE beauty.academy_reviews SET moderation_status=p->>'status',updated_at=now() WHERE booking_id=target;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 ELSE RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,p->>'action',target,p->>'reason');
END $$;
CREATE FUNCTION beauty.my_academy_reviews() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('booking_id',r.booking_id,'rating',r.rating,'body',r.body,'teaching_rating',r.teaching_rating,'value_rating',r.value_rating,'moderation_status',r.moderation_status)),'[]'::jsonb)
 FROM beauty.academy_reviews r JOIN beauty.academy_bookings b ON b.id=r.booking_id WHERE b.learner_id=beauty.academy_actor()
$$;
CREATE FUNCTION beauty.owner_academy_reviews() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.require_owner();
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(r)||jsonb_build_object('title',c.title) ORDER BY r.updated_at DESC) FROM beauty.academy_reviews r JOIN beauty.academy_bookings b ON b.id=r.booking_id JOIN beauty.academy_courses c ON c.id=b.course_id),'[]'::jsonb);
END $$;
-- Public reviews contain no booking IDs or learner identities. Exclude hidden
-- reviews and withdrawn courses from every public catalogue/profile projection.
ALTER FUNCTION beauty.academy_public_catalogue(boolean) RENAME TO academy_catalogue_before_reviews;
REVOKE ALL ON FUNCTION beauty.academy_catalogue_before_reviews(boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_public_catalogue(partners boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;
BEGIN
 data:=beauty.academy_catalogue_before_reviews(partners);
 RETURN data||jsonb_build_object('reviews',coalesce((SELECT jsonb_agg(jsonb_build_object('course_id',b.course_id,'trainer_id',b.trainer_id,'course_title',(SELECT title FROM beauty.academy_courses original WHERE original.id=b.course_id),'rating',r.rating,'body',r.body,'teaching_rating',r.teaching_rating,'value_rating',r.value_rating,'created_at',r.created_at,'response_body',r.response_body) ORDER BY r.created_at DESC)
 FROM beauty.academy_reviews r JOIN beauty.academy_bookings b ON b.id=r.booking_id WHERE r.moderation_status='visible' AND b.status='completed' AND b.attendance='attended'
 AND EXISTS(SELECT FROM jsonb_array_elements(data->'courses') c WHERE c->>'trainer_id'=b.trainer_id::text)),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION beauty.academy_review_action(jsonb),beauty.my_academy_reviews(),beauty.owner_academy_reviews(),beauty.academy_public_catalogue(boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_review_action(jsonb),beauty.my_academy_reviews(),beauty.owner_academy_reviews(),beauty.academy_public_catalogue(boolean) TO beauty_app;
-- Existing authenticated overview may retain a participant's own hidden review,
-- but other signed-in learners must never receive moderated content.
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.academy_overview_base(boolean,boolean,boolean)'::regprocedure) INTO old;
 updated:=replace(old,'WHERE NOT existing OR actor IN (b.trainer_id,b.learner_id)',
 'WHERE (r.moderation_status=''visible'' OR is_owner OR actor IN (b.trainer_id,b.learner_id)) AND (NOT existing OR actor IN (b.trainer_id,b.learner_id))');
 IF old=updated THEN RAISE EXCEPTION 'ACADEMY_REVIEW_VISIBILITY_PATCH_MISMATCH';END IF;
 EXECUTE updated;
END $$;
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_review_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_review_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p->>'action'='review' THEN
  PERFORM beauty.academy_review_action(p||jsonb_build_object('booking_id',p->>'id'));RETURN (p->>'id')::uuid;
 END IF;
 RETURN beauty.academy_manage_review_base(p,partners,klarna);
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;
