-- Read-only unified Owner history. No historical values or roles are invented.
CREATE FUNCTION beauty.owner_activity_page(filters jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb;needle text:=coalesce(filters->>'q','');
BEGIN
 PERFORM beauty.require_owner();
 IF jsonb_typeof(filters) IS DISTINCT FROM 'object' OR length(needle)>200 OR length(coalesce(filters->>'action',''))>100 THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 WITH combined AS(
 SELECT 'legacy:'||a.id::text AS key,'legacy'::text AS source,a.actor_user_id AS actor,a.actor_role AS role,a.action,coalesce(a.target_type,'user') AS target_type,coalesce(a.target_id,a.target_user_id) AS target,a.reason,a.created_at AS at,NULL::bigint AS amount,NULL::jsonb AS previous,NULL::jsonb AS updated FROM beauty.admin_audit_logs a
 UNION ALL SELECT 'delegation:'||a.id::text,'delegation',a.actor_id,NULL,a.action,'admin_record',a.target_id,a.explanation,a.created_at,NULL,a.previous,a.current_value FROM beauty.delegated_admin_audit a
 UNION ALL SELECT 'application:'||a.application_id::text||':'||a.revision::text,'application',a.reviewer_id,'owner','application.'||a.decision,'application',a.application_id,a.reason,a.decided_at,NULL,NULL,jsonb_build_object('status',a.decision,'revision',a.revision) FROM beauty.application_decisions a
 UNION ALL SELECT 'refund:'||a.request_id::text,'refund',a.actor_id,CASE WHEN a.owner_override THEN 'owner' ELSE 'admin' END,'refund.authorised','original_transaction',s.original_id,a.explanation,a.authorised_at,a.amount_pence,NULL,NULL FROM beauty.refund_authority_reservations a JOIN beauty.refund_authority_sources s ON s.id=a.source_id
 ), filtered AS(
 SELECT c.*,u.display_name AS actor_name FROM combined c LEFT JOIN beauty.users u ON u.id=c.actor
 WHERE (nullif(filters->>'actor','') IS NULL OR c.actor=(filters->>'actor')::uuid)
 AND (nullif(filters->>'action','') IS NULL OR c.action=filters->>'action')
 AND (nullif(filters->>'from','') IS NULL OR c.at>=(filters->>'from')::timestamptz)
 AND (nullif(filters->>'to','') IS NULL OR c.at<=(filters->>'to')::timestamptz)
 AND (nullif(filters->>'before','') IS NULL OR (c.at,c.key)<((filters->>'before')::timestamptz,coalesce(filters->>'cursor','')))
 AND (needle='' OR strpos(lower(concat_ws(' ',c.key,c.action,c.actor::text,u.display_name,c.target::text,c.reason)),lower(needle))>0)
 ORDER BY c.at DESC,c.key DESC LIMIT 101
 ), page AS(SELECT * FROM filtered ORDER BY at DESC,key DESC LIMIT 100)
 SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',key,'source',source,'actorId',actor,'actorName',actor_name,'actorRole',role,'action',action,'targetType',target_type,'targetId',target,'reason',reason,'at',at,'amountPence',amount,'previous',previous,'updated',updated) ORDER BY at DESC,key DESC) FROM page),'[]'::jsonb),'completeHistory',true,'hasMore',(SELECT count(*)>100 FROM filtered),'next',CASE WHEN (SELECT count(*)>100 FROM filtered) THEN (SELECT jsonb_build_object('before',at,'cursor',key) FROM page ORDER BY at,key LIMIT 1) ELSE NULL END) INTO result;
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_activity_page(jsonb) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_activity_page(jsonb) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_activity_page(jsonb) TO beauty_app;
