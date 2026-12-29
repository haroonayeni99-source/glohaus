-- Explicitly delegated platform review; Owner settings and audit stay private.
ALTER TABLE beauty.application_decisions ADD COLUMN reviewer_role text NOT NULL DEFAULT 'owner' CHECK(reviewer_role IN('owner','admin'));
CREATE FUNCTION beauty.require_application_reviewer(target uuid,next_decision text,why text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;kind text;capability text;
BEGIN
 IF EXISTS(SELECT FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id WHERE u.auth_id=beauty.auth_id() AND r.role='owner') THEN RETURN beauty.require_owner();END IF;
 actor:=beauty.require_admin_permission('applications.view',NULL,false);
 SELECT reference INTO kind FROM beauty.support_requests WHERE id=target;
 IF kind NOT IN('Professional application: verification','Academy application: independent trainer','Academy application: training organisation','Academy application: partnership') OR kind IS NULL THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT FROM beauty.support_requests r JOIN beauty.users u ON lower(u.email)=lower(r.email) WHERE r.id=target AND (u.id=actor OR EXISTS(SELECT FROM beauty.user_roles ur WHERE ur.user_id=u.id AND ur.role='owner'))) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF why='Owner decision recorded' THEN RAISE EXCEPTION 'EXPLANATION_REQUIRED' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT FROM beauty.application_accounts a JOIN beauty.user_roles r ON r.user_id=a.user_id WHERE a.application_id=target AND (a.user_id=actor OR r.role='owner')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 capability:=CASE WHEN kind='Professional application: verification' THEN CASE WHEN next_decision IN('suspended','revoked') THEN 'professionals.suspend' ELSE 'professionals.approve' END ELSE 'trainers.approve' END;
 RETURN beauty.require_admin_permission(capability,why,true);
END $$;
REVOKE ALL ON FUNCTION beauty.require_application_reviewer(uuid,text,text) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.require_application_reviewer(uuid,text,text) TO beauty_admin_ops;
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.owner_decide_application_base(uuid,text,text,integer)'::regprocedure) INTO old;
 updated:=replace(old,'actor uuid:=beauty.require_owner();','actor uuid:=beauty.require_application_reviewer(target,next_decision,why);');
 updated:=replace(updated,'reason,reviewer_id) VALUES(target,current_revision+1,next_decision,why,actor);','reason,reviewer_id,reviewer_role) VALUES(target,current_revision+1,next_decision,why,actor,CASE WHEN EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role=''owner'') THEN ''owner'' ELSE ''admin'' END);');
 IF old=updated THEN RAISE EXCEPTION 'APPLICATION_REVIEW_CAPABILITY_PATCH_MISMATCH';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('beauty.owner_decide_application_delivery_base(uuid,text,text,integer)'::regprocedure) INTO old;
 updated:=replace(old,'SELECT target,beauty.require_owner(),status,','SELECT target,beauty.require_application_reviewer(target,next_decision,why),status,');
 IF old=updated THEN RAISE EXCEPTION 'APPLICATION_DELIVERY_CAPABILITY_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
CREATE FUNCTION beauty.my_admin_capabilities() RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;result text[];
BEGIN
 IF EXISTS(SELECT FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id WHERE u.auth_id=beauty.auth_id() AND r.role='owner') THEN PERFORM beauty.require_owner();RETURN ARRAY['applications.view','professionals.approve','trainers.approve','documents.review','professionals.suspend','courses.manage','certificates.review','enquiries.manage','complaints.manage','refunds.authorise','content.moderate'];END IF;
 actor:=beauty.require_admin();
 SELECT permissions INTO result FROM beauty.delegated_admin_access WHERE user_id=actor AND enabled;
 IF result IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;RETURN result;
END $$;
CREATE FUNCTION beauty.admin_application_overview() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.require_admin_permission('applications.view',NULL,false);
 RETURN jsonb_build_object('permissions',beauty.my_admin_capabilities(),
 'requests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'email',r.email,'topic',r.topic,'reference',r.reference,'message',r.message,'status',r.status,'created_at',r.created_at,'information_received_at',a.information_received_at) ORDER BY r.created_at DESC,r.id) FROM beauty.support_requests r LEFT JOIN beauty.application_accounts a ON a.application_id=r.id WHERE r.reference IN('Professional application: verification','Academy application: independent trainer','Academy application: training organisation','Academy application: partnership')),'[]'::jsonb),
 'history',coalesce((SELECT jsonb_agg(jsonb_build_object('application_id',d.application_id,'decision',d.decision,'reason',d.reason,'reviewer',u.display_name,'reviewer_role',d.reviewer_role,'decided_at',d.decided_at,'revision',d.revision) ORDER BY d.decided_at DESC,d.revision DESC) FROM beauty.application_decisions d JOIN beauty.users u ON u.id=d.reviewer_id),'[]'::jsonb));
END $$;
CREATE FUNCTION beauty.admin_application_case(target uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_admin_permission('applications.view',NULL,false);result jsonb;capabilities text[];
BEGIN
 IF NOT EXISTS(SELECT FROM beauty.support_requests WHERE id=target AND reference IN('Professional application: verification','Academy application: independent trainer','Academy application: training organisation','Academy application: partnership')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 result:=beauty.support_case(target,NULL,true);capabilities:=beauty.my_admin_capabilities();
 IF NOT EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor AND role='owner') THEN result:=jsonb_set(result,'{events}',coalesce((SELECT jsonb_agg(e) FROM jsonb_array_elements(result->'events') e WHERE e->>'public'='true'),'[]'::jsonb));END IF;
 IF NOT 'documents.review'=ANY(capabilities) THEN result:=jsonb_set(result,'{evidence}','[]'::jsonb);END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.my_admin_capabilities(),beauty.admin_application_overview(),beauty.admin_application_case(uuid) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.my_admin_capabilities(),beauty.admin_application_overview(),beauty.admin_application_case(uuid) TO beauty_app;
