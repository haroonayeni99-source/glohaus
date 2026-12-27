-- Platform approval is not accreditation. External course claims require their
-- own evidence and decision tied to the unchanged course content.
ALTER TABLE beauty.academy_courses DROP CONSTRAINT academy_courses_qualification_check;
ALTER TABLE beauty.academy_courses DROP CONSTRAINT academy_courses_check;
ALTER TABLE beauty.academy_courses ADD CONSTRAINT academy_certificate_type CHECK(qualification IN('attendance','completion','accredited','none'));
ALTER TABLE beauty.academy_courses ADD CONSTRAINT academy_certificate_claim CHECK(
 (qualification='accredited' AND length(trim(coalesce(accreditation,'')))>=5)
 OR (qualification IN('attendance','completion','none') AND nullif(accreditation,'') IS NULL));
CREATE TABLE beauty.academy_course_recognition(
 course_id uuid PRIMARY KEY REFERENCES beauty.academy_courses(id),
 evidence text NOT NULL CHECK(length(trim(evidence)) BETWEEN 10 AND 2000),
 claim_snapshot jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','verified','declined','awaiting_information','revoked')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 submitted_at timestamptz NOT NULL DEFAULT now(),
 reviewer_id uuid REFERENCES beauty.users(id),decided_at timestamptz,
 reason text,expires_at timestamptz
);
ALTER TABLE beauty.academy_course_recognition ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_course_recognition FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_course_recognition FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
-- Reviewed private projection; never add evidence/reviewer fields to catalogue.
CREATE FUNCTION beauty.academy_recognition_current(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM beauty.academy_course_recognition r JOIN beauty.academy_courses c ON c.id=r.course_id
 WHERE r.course_id=target AND r.status='verified' AND (r.expires_at IS NULL OR r.expires_at>greatest(now(),c.ends_at))
 AND r.claim_snapshot=(to_jsonb(c)-'status'-'revision'-'share_code'))
$$;
CREATE FUNCTION beauty.academy_recognition_list(owner_view boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();
BEGIN
 IF owner_view THEN PERFORM beauty.require_owner();END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(r)-'claim_snapshot'||jsonb_build_object('title',c.title,'claim',c.accreditation,'current',beauty.academy_recognition_current(c.id)) ORDER BY r.submitted_at DESC)
 FROM beauty.academy_course_recognition r JOIN beauty.academy_courses c ON c.id=r.course_id WHERE owner_view OR c.trainer_id=actor),'[]'::jsonb);
END $$;
CREATE FUNCTION beauty.academy_recognition_action(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); target uuid:=(p->>'course_id')::uuid; c beauty.academy_courses; r beauty.academy_course_recognition;
BEGIN
 SELECT * INTO c FROM beauty.academy_courses WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM beauty.academy_course_recognition WHERE course_id=target FOR UPDATE;
 IF p->>'action'='submitRecognition' THEN
  IF c.trainer_id<>actor OR c.qualification<>'accredited' OR NOT EXISTS(SELECT FROM beauty.academy_trainers t WHERE t.user_id=actor AND t.status='verified' AND (t.verified_until IS NULL OR t.verified_until>now())) THEN
   RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
  INSERT INTO beauty.academy_course_recognition(course_id,evidence,claim_snapshot)
  VALUES(target,p->>'evidence',to_jsonb(c)-'status'-'revision'-'share_code')
  ON CONFLICT(course_id) DO UPDATE SET evidence=excluded.evidence,claim_snapshot=excluded.claim_snapshot,status='pending',revision=academy_course_recognition.revision+1,submitted_at=now(),reviewer_id=NULL,decided_at=NULL,reason=NULL,expires_at=NULL;
 ELSIF p->>'action'='decideRecognition' THEN
  PERFORM beauty.require_owner();
  IF r.course_id IS NULL OR r.revision IS DISTINCT FROM (p->>'revision')::integer THEN RAISE EXCEPTION 'REVISION_CONFLICT' USING ERRCODE='40001';END IF;
  IF r.claim_snapshot IS DISTINCT FROM (to_jsonb(c)-'status'-'revision'-'share_code') THEN RAISE EXCEPTION 'COURSE_CLAIM_CHANGED' USING ERRCODE='22023';END IF;
  IF p->>'status' NOT IN('verified','declined','awaiting_information','revoked') OR length(trim(coalesce(p->>'reason','')))<5
   OR ((p->>'expires_at')::timestamptz IS NOT NULL AND (p->>'expires_at')::timestamptz<=greatest(now(),c.ends_at)) THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
  UPDATE beauty.academy_course_recognition SET status=p->>'status',revision=revision+1,reviewer_id=actor,decided_at=now(),reason=p->>'reason',expires_at=(p->>'expires_at')::timestamptz WHERE course_id=target;
 ELSE RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,p->>'action',target,jsonb_build_object('previous_status',r.status,'status',p->>'status','reason',p->>'reason')::text);
END $$;
REVOKE ALL ON FUNCTION beauty.academy_recognition_current(uuid),beauty.academy_recognition_list(boolean),beauty.academy_recognition_action(jsonb) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_recognition_list(boolean),beauty.academy_recognition_action(jsonb) TO beauty_app;
-- Permit non-qualification certificates without weakening the independent
-- evidence requirement for external recognition.
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.academy_publish_own_course(uuid,integer,boolean)'::regprocedure) INTO old;
 updated:=replace(old,'OR c.qualification<>''attendance'' OR c.accreditation IS NOT NULL',
 'OR (c.qualification=''accredited'' AND NOT beauty.academy_recognition_current(c.id))');
 IF old=updated THEN RAISE EXCEPTION 'CERTIFICATE_TYPE_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_recognition_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_recognition_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p->>'action'='publish' AND EXISTS(SELECT FROM beauty.academy_courses c WHERE c.id=(p->>'id')::uuid AND c.qualification='accredited' AND NOT beauty.academy_recognition_current(c.id)) THEN
  RAISE EXCEPTION 'COURSE_RECOGNITION_REQUIRED' USING ERRCODE='42501';END IF;
 RETURN beauty.academy_manage_recognition_base(p,partners,klarna);
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;
ALTER FUNCTION beauty.academy_public_catalogue(boolean) RENAME TO academy_catalogue_before_recognition;
REVOKE ALL ON FUNCTION beauty.academy_catalogue_before_recognition(boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_public_catalogue(partners boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;courses jsonb;
BEGIN
 data:=beauty.academy_catalogue_before_recognition(partners);
 courses:=coalesce((SELECT jsonb_agg(c) FROM jsonb_array_elements(data->'courses') c WHERE c->>'qualification'<>'accredited' OR beauty.academy_recognition_current((c->>'id')::uuid)),'[]'::jsonb);
 data:=jsonb_set(data,'{courses}',courses);
 data:=jsonb_set(data,'{trainers}',coalesce((SELECT jsonb_agg(t) FROM jsonb_array_elements(data->'trainers') t WHERE EXISTS(SELECT FROM jsonb_array_elements(courses) c WHERE c->>'trainer_id'=t->>'user_id')),'[]'::jsonb));
 RETURN jsonb_set(data,'{reviews}',coalesce((SELECT jsonb_agg(r) FROM jsonb_array_elements(data->'reviews') r WHERE EXISTS(SELECT FROM jsonb_array_elements(courses) c WHERE c->>'trainer_id'=r->>'trainer_id')),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION beauty.academy_public_catalogue(boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_public_catalogue(boolean) TO beauty_app;
