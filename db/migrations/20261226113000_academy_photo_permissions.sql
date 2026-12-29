-- Isolated first: no production migration or payment setting change.
ALTER FUNCTION beauty.academy_public_catalogue(boolean) RENAME TO academy_unreviewed_catalogue;
REVOKE ALL ON FUNCTION beauty.academy_unreviewed_catalogue(boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE TABLE beauty.academy_photos (
 id uuid PRIMARY KEY, course_id uuid NOT NULL REFERENCES beauty.academy_courses(id), trainer_id uuid NOT NULL REFERENCES beauty.academy_trainers(user_id),
 blob_path text NOT NULL UNIQUE, mime_type text NOT NULL DEFAULT 'image/webp' CHECK(mime_type='image/webp'),
 kind text NOT NULL CHECK(kind IN('class','demonstration','certificate')),alt_text text NOT NULL CHECK(length(trim(alt_text)) BETWEEN 3 AND 200),
 identifiable_people int NOT NULL CHECK(identifiable_people BETWEEN 0 AND 100), consent_references jsonb NOT NULL CHECK(jsonb_typeof(consent_references)='array' AND jsonb_array_length(consent_references)=identifiable_people),
 certificate_details_hidden boolean NOT NULL, CHECK(kind<>'certificate' OR certificate_details_hidden),consent_attested_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','approved','rejected','withdrawn')), approved_by uuid REFERENCES beauty.users(id),approved_at timestamptz,withdrawn_at timestamptz,reason text,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status<>'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND approved_by<>trainer_id)),CHECK(status<>'withdrawn' OR withdrawn_at IS NOT NULL),
 CHECK(blob_path='academy/photos/'||trainer_id::text||'/'||id::text||'.webp')
);
CREATE INDEX academy_photos_course_status ON beauty.academy_photos(course_id,status);
ALTER TABLE beauty.academy_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_photos FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_photos FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_photo_trainer_ready(course uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM beauty.academy_courses c JOIN beauty.academy_trainers t ON t.user_id=c.trainer_id JOIN beauty.users u ON u.id=t.user_id
 WHERE c.id=course AND c.status<>'cancelled' AND t.status='verified' AND t.verified_until>greatest(c.ends_at,now()) AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now());
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION beauty.academy_photo_upload_access(course uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();
BEGIN
 PERFORM beauty.academy_photo_trainer_ready(course);
 IF NOT EXISTS(SELECT FROM beauty.academy_courses WHERE id=course AND trainer_id=actor) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $$;
CREATE FUNCTION beauty.academy_photo_register(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_photo_upload_access((p->>'courseId')::uuid); target uuid:=(p->>'id')::uuid; item jsonb;
BEGIN
 PERFORM 1 FROM beauty.academy_courses WHERE id=(p->>'courseId')::uuid FOR UPDATE;
 IF (SELECT count(*) FROM beauty.academy_photos WHERE course_id=(p->>'courseId')::uuid AND status IN('pending','approved'))>=25 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF p->'consentConfirmed' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p->'consentReferences') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'consentReferences') IS DISTINCT FROM (p->>'identifiablePeople')::int THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p->'consentReferences') LOOP
  IF jsonb_typeof(item)<>'string' OR length(trim(item#>>'{}')) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 END LOOP;
 INSERT INTO beauty.academy_photos(id,course_id,trainer_id,blob_path,kind,alt_text,identifiable_people,consent_references,certificate_details_hidden) VALUES(target,(p->>'courseId')::uuid,actor,p->>'blobPath',p->>'kind',p->>'altText',(p->>'identifiablePeople')::int,p->'consentReferences',(p->>'certificateDetailsHidden')::boolean);
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'photoSubmitted',target,'Permission attested; independent image review required');RETURN target;
END $$;
CREATE FUNCTION beauty.academy_photo_decision(p jsonb,is_owner boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); photo beauty.academy_photos; op text:=p->>'action';
BEGIN
 IF is_owner THEN PERFORM beauty.require_owner(); END IF;
 SELECT * INTO photo FROM beauty.academy_photos WHERE id=(p->>'id')::uuid FOR UPDATE;
 IF NOT FOUND OR (NOT is_owner AND photo.trainer_id<>actor) OR length(trim(coalesce(p->>'reason',''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF op='withdraw' THEN
 UPDATE beauty.academy_photos SET status='withdrawn',withdrawn_at=coalesce(withdrawn_at,now()),reason=p->>'reason' WHERE id=photo.id;
 ELSIF op IN('approve','reject') THEN
 IF NOT is_owner OR actor=photo.trainer_id OR photo.status<>'pending' OR (op='approve' AND p->'checks' IS DISTINCT FROM 'true'::jsonb) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF op='approve' THEN PERFORM beauty.academy_photo_trainer_ready(photo.course_id); END IF;
 UPDATE beauty.academy_photos SET status=CASE WHEN op='approve' THEN 'approved' ELSE 'rejected' END,approved_by=CASE WHEN op='approve' THEN actor END,approved_at=CASE WHEN op='approve' THEN now() END,reason=p->>'reason' WHERE id=photo.id;
 ELSE RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'photo:'||op,photo.id,p->>'reason');RETURN photo.id;
END $$;
CREATE FUNCTION beauty.academy_photo_list(course uuid,is_owner boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();
BEGIN
 IF is_owner THEN PERFORM beauty.require_owner();END IF;
 IF NOT is_owner AND NOT EXISTS(SELECT FROM beauty.academy_courses WHERE id=course AND trainer_id=actor) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(p)-'blob_path' ORDER BY p.created_at) FROM beauty.academy_photos p WHERE p.course_id=course),'[]'::jsonb);
END $$;
CREATE FUNCTION beauty.academy_photo_private_path(photo uuid,is_owner boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();result jsonb;
BEGIN
 IF is_owner THEN PERFORM beauty.require_owner();END IF;
 SELECT jsonb_build_object('blob_path',p.blob_path,'mime_type',p.mime_type) INTO result FROM beauty.academy_photos p WHERE p.id=photo AND (is_owner OR p.trainer_id=actor);
 IF result IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;RETURN result;
END $$;
CREATE FUNCTION beauty.academy_public_photo(photo uuid,partners boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('blob_path',p.blob_path,'mime_type',p.mime_type) FROM beauty.academy_photos p WHERE p.id=photo AND p.status='approved' AND p.withdrawn_at IS NULL AND EXISTS(SELECT FROM jsonb_array_elements(beauty.academy_unreviewed_catalogue(partners)->'courses') c WHERE (c->>'id')::uuid=p.course_id);
$$;
CREATE FUNCTION beauty.academy_consent_catalogue(partners boolean) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;
BEGIN
 data:=beauty.academy_unreviewed_catalogue(partners);
 data:=jsonb_set(data,'{trainers}',coalesce((SELECT jsonb_agg(t-'profile_image_url'-'cover_image_url'-'portfolio'-'demonstration_url') FROM jsonb_array_elements(data->'trainers') t),'[]'::jsonb));
 RETURN jsonb_set(data,'{courses}',coalesce((SELECT jsonb_agg((c-'image_url'-'demonstration_url')||jsonb_build_object('photos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'url','/api/academy/photos/'||p.id::text,'kind',p.kind,'alt_text',p.alt_text) ORDER BY p.created_at) FROM beauty.academy_photos p WHERE p.course_id=(c->>'id')::uuid AND p.status='approved' AND p.withdrawn_at IS NULL),'[]'::jsonb))) FROM jsonb_array_elements(data->'courses') c),'[]'::jsonb));
END $$;
CREATE FUNCTION beauty.academy_public_catalogue(partners boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT beauty.academy_consent_catalogue(partners) $$;
REVOKE ALL ON FUNCTION beauty.academy_photo_trainer_ready(uuid),beauty.academy_photo_upload_access(uuid),beauty.academy_photo_register(jsonb),beauty.academy_photo_decision(jsonb,boolean),beauty.academy_photo_list(uuid,boolean),beauty.academy_photo_private_path(uuid,boolean),beauty.academy_public_photo(uuid,boolean),beauty.academy_consent_catalogue(boolean),beauty.academy_public_catalogue(boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_photo_upload_access(uuid),beauty.academy_photo_register(jsonb),beauty.academy_photo_decision(jsonb,boolean),beauty.academy_photo_list(uuid,boolean),beauty.academy_photo_private_path(uuid,boolean),beauty.academy_public_photo(uuid,boolean),beauty.academy_consent_catalogue(boolean),beauty.academy_public_catalogue(boolean) TO beauty_app;
