-- Unified read model over existing authoritative case/refund records. Never
-- associate public support requests by a caller-supplied name or email address.
CREATE FUNCTION beauty.marketplace_resolution_overview(is_owner boolean,before_at timestamptz DEFAULT NULL,before_key text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); result jsonb;
BEGIN
 IF is_owner THEN PERFORM beauty.require_owner(); END IF;
 IF (before_at IS NULL)<>(before_key IS NULL) THEN RAISE EXCEPTION 'INVALID_CURSOR' USING ERRCODE='22023'; END IF;
 WITH cases AS (
  SELECT 'service-refund:'||r.id::text AS key,r.id AS id,'service'::text AS source,b.id AS source_id,
   'refund'::text AS kind,b.service_name AS title,r.status,r.reason,r.amount_pence,
   coalesce(r.overridden_at,r.created_at) AS updated_at,
   CASE WHEN is_owner THEN '/admin#refund-appeals' WHEN b.customer_id=actor THEN '/account/bookings/'||b.id::text ELSE '/professional/bookings' END AS href
  FROM beauty.refund_decisions r JOIN beauty.bookings b ON b.id=r.booking_id JOIN beauty.professional_profiles p ON p.id=b.professional_id
  WHERE is_owner OR actor IN(b.customer_id,p.user_id)
  UNION ALL
  SELECT 'service-appeal:'||a.id::text,a.id,'service',b.id,'appeal',b.service_name,a.status,a.reason,NULL::int,coalesce(a.resolved_at,a.created_at),
   CASE WHEN is_owner THEN '/admin#refund-appeals' WHEN b.customer_id=actor THEN '/account/bookings/'||b.id::text ELSE '/professional/bookings' END
  FROM beauty.refund_appeals a JOIN beauty.bookings b ON b.id=a.booking_id JOIN beauty.professional_profiles p ON p.id=b.professional_id
  WHERE is_owner OR actor IN(b.customer_id,p.user_id)
  UNION ALL
  SELECT 'service-dispute:'||d.id::text,d.id,'service',b.id,'payment dispute',b.service_name,d.status,coalesce(d.reason,'Payment dispute'),d.amount_pence,d.updated_at,
   CASE WHEN is_owner THEN '/admin#payment-disputes' WHEN b.customer_id=actor THEN '/account/bookings/'||b.id::text ELSE '/professional/finances' END
  FROM beauty.booking_disputes d JOIN beauty.bookings b ON b.id=d.booking_id JOIN beauty.professional_profiles p ON p.id=b.professional_id
  WHERE is_owner OR actor IN(b.customer_id,p.user_id)
  UNION ALL
  SELECT 'product-refund:'||r.id::text,r.id,'product',o.id,'refund',o.professional_name||' order',r.status,r.reason,r.amount_pence,r.updated_at,
   CASE WHEN is_owner THEN '/admin#orders' WHEN o.customer_id=actor THEN '/account/orders' ELSE '/professional/orders' END
  FROM beauty.product_order_refund_decisions r JOIN beauty.product_orders o ON o.id=r.order_id JOIN beauty.professional_profiles p ON p.id=o.professional_id
  WHERE is_owner OR actor IN(o.customer_id,p.user_id)
  UNION ALL
  SELECT 'academy-case:'||c.id::text,c.id,'academy',b.id,c.kind,ac.title,c.status,c.reason,c.approved_refund_pence,c.created_at,
   CASE WHEN is_owner THEN '/admin/academy' ELSE '/academy/bookings' END
  FROM beauty.academy_cases c JOIN beauty.academy_bookings b ON b.id=c.booking_id JOIN beauty.academy_courses ac ON ac.id=b.course_id
  WHERE is_owner OR actor IN(b.learner_id,b.trainer_id)
 ), page AS (
  SELECT * FROM cases WHERE before_at IS NULL OR (updated_at,key)<(before_at,before_key)
  ORDER BY updated_at DESC,key DESC LIMIT 51
 )
 SELECT jsonb_build_object('cases',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY updated_at DESC,key DESC) FROM (SELECT * FROM page ORDER BY updated_at DESC,key DESC LIMIT 50) p),'[]'::jsonb),
 'hasMore',(SELECT count(*)>50 FROM page)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.marketplace_resolution_overview(boolean,timestamptz,text) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.marketplace_resolution_overview(boolean,timestamptz,text) TO beauty_app;
