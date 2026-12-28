-- Public report references are independent random identifiers, never booking IDs.
ALTER TABLE beauty.academy_reviews ADD COLUMN public_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
DO $$ DECLARE source text; updated text; BEGIN
 SELECT pg_get_functiondef('beauty.academy_catalogue_before_recognition(boolean)'::regprocedure) INTO source;
 updated:=replace(source,'''course_id'',b.course_id','''id'',r.public_id,''course_id'',b.course_id');
 IF updated=source THEN RAISE EXCEPTION 'ACADEMY_PUBLIC_REVIEW_PATCH_MISMATCH'; END IF;
 updated:=replace(updated,$clause$AND b.attendance='attended'$clause$,$clause$AND b.attendance='attended' AND b.learner_id<>b.trainer_id AND EXISTS(SELECT FROM beauty.academy_courses completed_course WHERE completed_course.id=b.course_id AND completed_course.ends_at<=now())$clause$);
 EXECUTE updated;
END $$;
CREATE FUNCTION beauty.trainer_academy_reviews() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); BEGIN
 IF NOT EXISTS(SELECT FROM beauty.academy_trainers WHERE user_id=actor AND status='verified' AND (verified_until IS NULL OR verified_until>now())) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('booking_id',r.booking_id,'title',c.title,'rating',r.rating,'body',r.body,'response_body',r.response_body,'moderation_status',r.moderation_status) ORDER BY r.created_at DESC)
 FROM beauty.academy_reviews r JOIN beauty.academy_bookings b ON b.id=r.booking_id JOIN beauty.academy_courses c ON c.id=b.course_id WHERE b.trainer_id=actor),'[]'::jsonb);
END $$;
CREATE TABLE beauty.academy_review_reports (
 review_id uuid NOT NULL REFERENCES beauty.academy_reviews(public_id),
 reporter_id uuid NOT NULL REFERENCES beauty.users(id),
 support_request_id uuid NOT NULL REFERENCES beauty.support_requests(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(review_id,reporter_id)
);
ALTER TABLE beauty.academy_review_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_review_reports FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_review_reports FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.report_academy_review(target uuid,reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); result uuid; person beauty.users; catalogue jsonb; BEGIN
 IF length(trim(coalesce(reason,''))) NOT BETWEEN 20 AND 1000 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('academy_review_report:'||actor::text,0));
 -- A report may target only feedback currently visible in the public catalogue.
 catalogue:=beauty.academy_public_catalogue(true);
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(catalogue->'reviews') r WHERE r->>'id'=target::text AND EXISTS(SELECT FROM jsonb_array_elements(catalogue->'courses') c WHERE c->>'trainer_id'=r->>'trainer_id')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT support_request_id INTO result FROM beauty.academy_review_reports WHERE review_id=target AND reporter_id=actor;
 IF FOUND THEN RETURN result; END IF;
 SELECT * INTO person FROM beauty.users WHERE id=actor;
 result:=beauty.submit_support_request(CASE WHEN length(trim(person.display_name))>=2 THEN left(trim(person.display_name),100) ELSE 'Account holder' END,person.email,'Complaint / appeal','Academy review '||target::text,trim(reason),encode(sha256(convert_to('academy_review_report:'||actor::text,'UTF8')),'hex'));
 INSERT INTO beauty.academy_review_reports(review_id,reporter_id,support_request_id) VALUES(target,actor,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.trainer_academy_reviews(),beauty.report_academy_review(uuid,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.trainer_academy_reviews(),beauty.report_academy_review(uuid,text) TO beauty_app;
