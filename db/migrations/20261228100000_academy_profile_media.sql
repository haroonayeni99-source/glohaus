-- Sanitised still images; explicit public-use purpose and private permission evidence.
ALTER TABLE beauty.academy_photos ALTER COLUMN course_id DROP NOT NULL;
ALTER TABLE beauty.academy_photos ADD COLUMN destination text NOT NULL DEFAULT 'course' CHECK(destination IN('course','profile','cover','portfolio'));
ALTER TABLE beauty.academy_photos ADD CHECK((destination='course')=(course_id IS NOT NULL));
CREATE FUNCTION beauty.academy_profile_photo_upload_access(trainer uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();BEGIN
 IF actor<>trainer OR NOT EXISTS(SELECT FROM beauty.academy_trainers t WHERE t.user_id=actor AND t.status='verified' AND (t.verified_until IS NULL OR t.verified_until>now())) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;RETURN actor;
END $$;
DO $$DECLARE source text;BEGIN
 SELECT pg_get_functiondef('beauty.academy_photo_trainer_ready(uuid)'::regprocedure) INTO source;
 EXECUTE replace(source,'t.verified_until>greatest(c.ends_at,now())','(t.verified_until IS NULL OR t.verified_until>greatest(c.ends_at,now()))');
END $$;
ALTER FUNCTION beauty.academy_photo_register(jsonb) RENAME TO academy_course_photo_register;
REVOKE ALL ON FUNCTION beauty.academy_course_photo_register(jsonb) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_photo_register(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;target uuid:=(p->>'id')::uuid;item jsonb;BEGIN
 IF coalesce(p->>'destination','course')='course' THEN RETURN beauty.academy_course_photo_register(p);END IF;
 actor:=beauty.academy_profile_photo_upload_access((p->>'trainerId')::uuid);
 PERFORM 1 FROM beauty.academy_trainers WHERE user_id=actor FOR UPDATE;
 IF p->>'destination' NOT IN('profile','cover','portfolio') OR p->>'courseId' IS NOT NULL OR p->'consentConfirmed' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p->'consentReferences') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'consentReferences') IS DISTINCT FROM (p->>'identifiablePeople')::int THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 IF (SELECT count(*) FROM beauty.academy_photos WHERE trainer_id=actor AND destination<>'course' AND status IN('pending','approved'))>=25 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p->'consentReferences') LOOP IF jsonb_typeof(item)<>'string' OR length(trim(item#>>'{}')) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;END LOOP;
 INSERT INTO beauty.academy_photos(id,trainer_id,blob_path,kind,alt_text,identifiable_people,consent_references,certificate_details_hidden,destination) VALUES(target,actor,p->>'blobPath',p->>'kind',p->>'altText',(p->>'identifiablePeople')::int,p->'consentReferences',(p->>'certificateDetailsHidden')::boolean,p->>'destination');
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'profilePhotoSubmitted',target,'Explicit public '||(p->>'destination')||' permission attested');RETURN target;
END $$;
ALTER FUNCTION beauty.academy_photo_decision(jsonb,boolean) RENAME TO academy_course_photo_decision;
REVOKE ALL ON FUNCTION beauty.academy_course_photo_decision(jsonb,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_photo_decision(p jsonb,is_owner boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();photo beauty.academy_photos;op text:=p->>'action';BEGIN
 SELECT * INTO photo FROM beauty.academy_photos WHERE id=(p->>'id')::uuid;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF photo.destination='course' THEN RETURN beauty.academy_course_photo_decision(p,coalesce(is_owner,false));END IF;
 IF is_owner THEN PERFORM beauty.require_owner();END IF;
 IF (NOT coalesce(is_owner,false) AND actor<>photo.trainer_id) OR length(trim(coalesce(p->>'reason',''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM beauty.academy_trainers WHERE user_id=photo.trainer_id FOR UPDATE;
 SELECT * INTO photo FROM beauty.academy_photos WHERE id=photo.id FOR UPDATE;
 IF op='withdraw' THEN UPDATE beauty.academy_photos SET status='withdrawn',withdrawn_at=coalesce(withdrawn_at,now()),reason=p->>'reason' WHERE id=photo.id;
 ELSIF op IN('approve','reject') THEN
  IF NOT coalesce(is_owner,false) OR actor=photo.trainer_id OR photo.status<>'pending' OR (op='approve' AND p->'checks' IS DISTINCT FROM 'true'::jsonb) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
  IF op='approve' THEN
   IF NOT EXISTS(SELECT FROM beauty.academy_trainers t JOIN beauty.users u ON u.id=t.user_id WHERE t.user_id=photo.trainer_id AND t.status='verified' AND (t.verified_until IS NULL OR t.verified_until>now()) AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
   IF photo.destination='portfolio' AND (SELECT count(*) FROM beauty.academy_photos WHERE trainer_id=photo.trainer_id AND destination='portfolio' AND status='approved')>=20 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
   IF photo.destination IN('profile','cover') THEN
    INSERT INTO beauty.academy_audit(actor,action,target,reason) SELECT actor,'photo:replaced',id,'Replaced by reviewed '||photo.destination FROM beauty.academy_photos WHERE trainer_id=photo.trainer_id AND destination=photo.destination AND status='approved';
    UPDATE beauty.academy_photos SET status='withdrawn',withdrawn_at=now(),reason='Replaced by reviewed image' WHERE trainer_id=photo.trainer_id AND destination=photo.destination AND status='approved';
   END IF;
  END IF;
  UPDATE beauty.academy_photos SET status=CASE WHEN op='approve' THEN 'approved' ELSE 'rejected' END,approved_by=CASE WHEN op='approve' THEN actor END,approved_at=CASE WHEN op='approve' THEN now() END,reason=p->>'reason' WHERE id=photo.id;
 ELSE RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'profilePhoto:'||op,photo.id,p->>'reason');RETURN photo.id;
END $$;
CREATE FUNCTION beauty.academy_profile_photo_list(trainer uuid,is_owner boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();BEGIN IF is_owner THEN PERFORM beauty.require_owner();ELSIF actor<>trainer THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(p)-'blob_path' ORDER BY p.created_at) FROM beauty.academy_photos p WHERE p.trainer_id=trainer AND p.destination<>'course'),'[]'::jsonb);END $$;
CREATE FUNCTION beauty.owner_academy_profile_media() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM beauty.require_owner();RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.user_id,'name',t.name) ORDER BY t.name,t.user_id) FROM beauty.academy_trainers t WHERE EXISTS(SELECT FROM beauty.academy_photos p WHERE p.trainer_id=t.user_id AND p.destination<>'course')),'[]'::jsonb);END $$;
ALTER FUNCTION beauty.academy_consent_catalogue(boolean) RENAME TO academy_course_consent_catalogue;
REVOKE ALL ON FUNCTION beauty.academy_course_consent_catalogue(boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_consent_catalogue(partners boolean) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;BEGIN data:=beauty.academy_course_consent_catalogue(partners);
 RETURN jsonb_set(data,'{trainers}',coalesce((SELECT jsonb_agg(t||jsonb_build_object(
 'profile_image_url',(SELECT '/api/academy/photos/'||p.id::text FROM beauty.academy_photos p WHERE p.trainer_id=(t->>'user_id')::uuid AND p.destination='profile' AND p.status='approved' AND p.withdrawn_at IS NULL ORDER BY p.approved_at DESC,p.id LIMIT 1),
 'cover_image_url',(SELECT '/api/academy/photos/'||p.id::text FROM beauty.academy_photos p WHERE p.trainer_id=(t->>'user_id')::uuid AND p.destination='cover' AND p.status='approved' AND p.withdrawn_at IS NULL ORDER BY p.approved_at DESC,p.id LIMIT 1),
 'portfolio',coalesce((SELECT jsonb_agg(jsonb_build_object('type','image','url','/api/academy/photos/'||p.id::text,'caption',p.alt_text) ORDER BY p.created_at,p.id) FROM beauty.academy_photos p WHERE p.trainer_id=(t->>'user_id')::uuid AND p.destination='portfolio' AND p.status='approved' AND p.withdrawn_at IS NULL),'[]'::jsonb))) FROM jsonb_array_elements(data->'trainers') t),'[]'::jsonb));END $$;
CREATE OR REPLACE FUNCTION beauty.academy_public_photo(photo uuid,partners boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('blob_path',p.blob_path,'mime_type',p.mime_type) FROM beauty.academy_photos p WHERE p.id=photo AND p.status='approved' AND p.withdrawn_at IS NULL AND EXISTS(SELECT FROM jsonb_array_elements(beauty.academy_public_catalogue(partners)->'courses') c WHERE CASE WHEN p.destination='course' THEN (c->>'id')::uuid=p.course_id ELSE (c->>'trainer_id')::uuid=p.trainer_id END);$$;
REVOKE ALL ON FUNCTION beauty.academy_profile_photo_upload_access(uuid),beauty.academy_photo_register(jsonb),beauty.academy_photo_decision(jsonb,boolean),beauty.academy_profile_photo_list(uuid,boolean),beauty.owner_academy_profile_media(),beauty.academy_consent_catalogue(boolean),beauty.academy_public_photo(uuid,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_profile_photo_upload_access(uuid),beauty.academy_photo_register(jsonb),beauty.academy_photo_decision(jsonb,boolean),beauty.academy_profile_photo_list(uuid,boolean),beauty.owner_academy_profile_media(),beauty.academy_consent_catalogue(boolean),beauty.academy_public_photo(uuid,boolean) TO beauty_app;
