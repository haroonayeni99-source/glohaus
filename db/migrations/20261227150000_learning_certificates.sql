-- Private platform attendance/completion records. External awarding bodies
-- remain responsible for their own qualifications and certificates.
CREATE TABLE beauty.academy_certificates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),booking_id uuid NOT NULL UNIQUE REFERENCES beauty.academy_bookings(id),
 learner_id uuid NOT NULL REFERENCES beauty.users(id),trainer_id uuid NOT NULL REFERENCES beauty.users(id),
 learner_name text NOT NULL,trainer_name text NOT NULL,course_title text NOT NULL,
 certificate_type text NOT NULL CHECK(certificate_type IN('attendance','completion')),
 course_ended_at timestamptz NOT NULL,issued_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,revoked_by uuid REFERENCES beauty.users(id),revocation_reason text
);
ALTER TABLE beauty.academy_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_certificates FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_certificates FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_issue_certificate(target uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();b beauty.academy_bookings;c beauty.academy_courses;result uuid;
BEGIN
 SELECT * INTO b FROM beauty.academy_bookings WHERE id=target AND learner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT id INTO result FROM beauty.academy_certificates WHERE booking_id=target;
 IF result IS NOT NULL THEN RETURN result;END IF;
 SELECT * INTO STRICT c FROM beauty.academy_courses WHERE id=b.course_id;
 IF b.status<>'completed' OR b.attendance IS DISTINCT FROM 'attended' OR c.ends_at>now()
  OR c.qualification NOT IN('attendance','completion') OR b.learner_confirmed_at IS NULL
  OR (b.checked_in_at IS NULL AND length(trim(coalesce(b.completion_evidence,'')))<5)
  OR EXISTS(SELECT FROM beauty.academy_cases x WHERE x.booking_id=b.id AND x.kind='completion' AND x.status<>'resolved')
 THEN RAISE EXCEPTION 'CERTIFICATE_NOT_AVAILABLE' USING ERRCODE='42501';END IF;
 INSERT INTO beauty.academy_certificates(booking_id,learner_id,trainer_id,learner_name,trainer_name,course_title,certificate_type,course_ended_at)
 SELECT b.id,actor,b.trainer_id,u.display_name,t.name,c.title,c.qualification,c.ends_at FROM beauty.users u JOIN beauty.academy_trainers t ON t.user_id=b.trainer_id WHERE u.id=actor RETURNING id INTO result;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'issueCertificate',result,'Verified completed learning record; no external accreditation claim');
 RETURN result;
END $$;
CREATE FUNCTION beauty.my_academy_certificates() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'booking_id',booking_id,'revoked_at',revoked_at)),'[]'::jsonb) FROM beauty.academy_certificates WHERE learner_id=beauty.academy_actor()
$$;
CREATE FUNCTION beauty.academy_certificate(target uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();result jsonb;
BEGIN
 SELECT to_jsonb(c)-'booking_id'-'learner_id'-'trainer_id'-'revoked_by' INTO result FROM beauty.academy_certificates c WHERE id=target AND actor IN(c.learner_id,c.trainer_id);
 IF result IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;RETURN result;
END $$;
CREATE FUNCTION beauty.owner_academy_certificates() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM beauty.require_owner();RETURN coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.issued_at DESC) FROM beauty.academy_certificates c),'[]'::jsonb);END $$;
CREATE FUNCTION beauty.owner_revoke_academy_certificate(target uuid,why text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner();
BEGIN
 IF length(trim(coalesce(why,''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 UPDATE beauty.academy_certificates SET revoked_at=now(),revoked_by=actor,revocation_reason=why WHERE id=target AND revoked_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';END IF;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'revokeCertificate',target,why);
END $$;
REVOKE ALL ON FUNCTION beauty.academy_issue_certificate(uuid),beauty.my_academy_certificates(),beauty.academy_certificate(uuid),beauty.owner_academy_certificates(),beauty.owner_revoke_academy_certificate(uuid,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_issue_certificate(uuid),beauty.my_academy_certificates(),beauty.academy_certificate(uuid),beauty.owner_academy_certificates(),beauty.owner_revoke_academy_certificate(uuid,text) TO beauty_app;
