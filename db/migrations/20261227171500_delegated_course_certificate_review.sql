-- Scoped review only. Financial resolution, settings and audit are separate.
CREATE FUNCTION beauty.require_course_reviewer(target uuid,why text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;BEGIN
 IF EXISTS(SELECT FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id WHERE u.auth_id=beauty.auth_id() AND r.role='owner') THEN RETURN beauty.require_owner();END IF;
 actor:=beauty.require_admin_permission('courses.manage',why,true);
 IF EXISTS(SELECT FROM beauty.academy_courses c WHERE c.id=target AND (c.trainer_id=actor OR EXISTS(SELECT FROM beauty.user_roles r WHERE r.user_id=c.trainer_id AND r.role='owner'))) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;RETURN actor;
END $$;
CREATE FUNCTION beauty.require_certificate_reviewer(provider uuid,learner uuid,why text,material boolean) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;BEGIN
 IF EXISTS(SELECT FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id WHERE u.auth_id=beauty.auth_id() AND r.role='owner') THEN RETURN beauty.require_owner();END IF;
 actor:=beauty.require_admin_permission('certificates.review',why,material);
 IF actor IN(provider,learner) OR EXISTS(SELECT FROM beauty.user_roles r WHERE r.user_id IN(provider,learner) AND r.role='owner') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;RETURN actor;
END $$;
REVOKE ALL ON FUNCTION beauty.require_course_reviewer(uuid,text),beauty.require_certificate_reviewer(uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.require_course_reviewer(uuid,text),beauty.require_certificate_reviewer(uuid,uuid,text,boolean) TO beauty_admin_ops;
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.academy_manage_base(jsonb,boolean,boolean)'::regprocedure) INTO old;
 updated:=replace(old,'IF op IN (''verify'',''publish'',''resolve'') THEN PERFORM beauty.require_owner(); END IF;', 'IF op=''publish'' THEN PERFORM beauty.require_course_reviewer(target,why); ELSIF op IN(''verify'',''resolve'') THEN PERFORM beauty.require_owner();END IF;');
 IF old=updated THEN RAISE EXCEPTION 'COURSE_CAPABILITY_PATCH_MISMATCH';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_recognition_action(jsonb)'::regprocedure) INTO old;
 updated:=replace(old,'PERFORM beauty.require_owner();','PERFORM beauty.require_certificate_reviewer(c.trainer_id,NULL,p->>''reason'',true);');
 IF old=updated THEN RAISE EXCEPTION 'RECOGNITION_CAPABILITY_PATCH_MISMATCH';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('beauty.owner_revoke_academy_certificate(uuid,text)'::regprocedure) INTO old;
 updated:=replace(old,'actor uuid:=beauty.require_owner();','actor uuid;');
 updated:=replace(updated,'BEGIN', 'BEGIN SELECT beauty.require_certificate_reviewer(c.trainer_id,c.learner_id,why,true) INTO actor FROM beauty.academy_certificates c WHERE c.id=target; IF actor IS NULL THEN RAISE EXCEPTION ''FORBIDDEN'' USING ERRCODE=''42501'';END IF;');
 IF old=updated THEN RAISE EXCEPTION 'CERTIFICATE_CAPABILITY_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
CREATE FUNCTION beauty.admin_course_overview() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('courses.manage',NULL,false);is_owner boolean;BEGIN
 SELECT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner') INTO is_owner;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'trainer_id',c.trainer_id,'trainer_name',t.name,'title',c.title,'description',c.description,'category',c.category,'qualification',c.qualification,'accreditation',c.accreditation,'starts_at',c.starts_at,'ends_at',c.ends_at,'status',c.status,'revision',c.revision,'learning_outcomes',c.learning_outcomes,'requirements',c.requirements,'cancellation_terms',c.cancellation_terms,'instructor_id',c.instructor_id) ORDER BY c.starts_at DESC,c.id) FROM beauty.academy_courses c JOIN beauty.academy_trainers t ON t.user_id=c.trainer_id WHERE is_owner OR (c.trainer_id<>actor AND NOT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=c.trainer_id AND role='owner'))),'[]'::jsonb);
END $$;
CREATE FUNCTION beauty.admin_course_recognitions() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('certificates.review',NULL,false);is_owner boolean;BEGIN
 SELECT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner') INTO is_owner;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(r)-'claim_snapshot'||jsonb_build_object('title',c.title,'claim',c.accreditation,'current',beauty.academy_recognition_current(c.id)) ORDER BY r.submitted_at DESC) FROM beauty.academy_course_recognition r JOIN beauty.academy_courses c ON c.id=r.course_id WHERE is_owner OR (c.trainer_id<>actor AND NOT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=c.trainer_id AND role='owner'))),'[]'::jsonb);
END $$;
CREATE FUNCTION beauty.admin_learning_certificates() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('certificates.review',NULL,false);is_owner boolean;BEGIN
 SELECT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner') INTO is_owner;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.issued_at DESC) FROM beauty.academy_certificates c WHERE is_owner OR (actor NOT IN(c.trainer_id,c.learner_id) AND NOT EXISTS(SELECT FROM beauty.user_roles WHERE user_id IN(c.trainer_id,c.learner_id) AND role='owner'))),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION beauty.admin_course_overview(),beauty.admin_course_recognitions(),beauty.admin_learning_certificates() FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.admin_course_overview(),beauty.admin_course_recognitions(),beauty.admin_learning_certificates() TO beauty_app;
