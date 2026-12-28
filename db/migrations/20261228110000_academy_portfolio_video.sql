-- Extend the existing private, independently reviewed media pipeline to uploaded portfolio videos.
DO $$DECLARE item record;BEGIN
 FOR item IN SELECT conname FROM pg_constraint WHERE conrelid='beauty.academy_photos'::regclass AND contype='c' AND (pg_get_constraintdef(oid) LIKE '%mime_type%' OR pg_get_constraintdef(oid) LIKE '%blob_path%') LOOP EXECUTE format('ALTER TABLE beauty.academy_photos DROP CONSTRAINT %I',item.conname);END LOOP;
END $$;
ALTER TABLE beauty.academy_photos ADD CHECK(
 (mime_type='image/webp' AND blob_path='academy/photos/'||trainer_id::text||'/'||id::text||'.webp') OR
 (destination='portfolio' AND mime_type IN('video/mp4','video/webm','video/quicktime') AND blob_path='academy/videos/'||trainer_id::text||'/'||id::text||CASE mime_type WHEN 'video/mp4' THEN '.mp4' WHEN 'video/webm' THEN '.webm' ELSE '.mov' END));
CREATE FUNCTION beauty.academy_video_register(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_profile_photo_upload_access((p->>'trainerId')::uuid);target uuid:=(p->>'id')::uuid;item jsonb;BEGIN
 PERFORM 1 FROM beauty.academy_trainers WHERE user_id=actor FOR UPDATE;
 IF EXISTS(SELECT FROM beauty.academy_photos WHERE id=target AND trainer_id=actor AND blob_path=p->>'blobPath' AND mime_type=p->>'mimeType' AND destination='portfolio') THEN RETURN target;END IF;
 IF p->>'mimeType' NOT IN('video/mp4','video/webm','video/quicktime') OR p->'consentConfirmed' IS DISTINCT FROM 'true'::jsonb OR p->'certificateDetailsHidden' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p->'consentReferences') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'consentReferences') IS DISTINCT FROM (p->>'identifiablePeople')::int THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 IF (SELECT count(*) FROM beauty.academy_photos WHERE trainer_id=actor AND destination<>'course' AND status IN('pending','approved'))>=25 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p->'consentReferences') LOOP IF jsonb_typeof(item)<>'string' OR length(trim(item#>>'{}')) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;END LOOP;
 INSERT INTO beauty.academy_photos(id,trainer_id,blob_path,mime_type,kind,alt_text,identifiable_people,consent_references,certificate_details_hidden,destination) VALUES(target,actor,p->>'blobPath',p->>'mimeType','demonstration',p->>'altText',(p->>'identifiablePeople')::int,p->'consentReferences',true,'portfolio');
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'portfolioVideoSubmitted',target,'Explicit public video permission attested; independent content review required');RETURN target;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_video_register(jsonb) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_video_register(jsonb) TO beauty_app;
DO $$DECLARE source text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.academy_consent_catalogue(boolean)'::regprocedure) INTO source;
 updated:=replace(source,'''type'', ''image''','''type'', CASE WHEN p.mime_type=''image/webp'' THEN ''image'' ELSE ''video'' END');
 -- Stored PL/pgSQL text preserves the original spacing.
 updated:=replace(updated,'''type'',''image''','''type'',CASE WHEN p.mime_type=''image/webp'' THEN ''image'' ELSE ''video'' END');
 IF updated=source THEN RAISE EXCEPTION 'ACADEMY_VIDEO_PROJECTION_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
