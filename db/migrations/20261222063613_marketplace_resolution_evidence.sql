-- Shared case communication. Original case/refund decisions stay authoritative;
-- posting evidence never approves a refund, releases earnings or changes money.
CREATE TABLE beauty.marketplace_resolution_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), case_key text NOT NULL,
 actor uuid NOT NULL REFERENCES beauty.users,actor_kind text NOT NULL CHECK(actor_kind IN ('customer','provider','owner')),
 kind text NOT NULL CHECK(kind IN ('evidence','request')),
 body text NOT NULL CHECK(length(trim(body)) BETWEEN 5 AND 2000),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketplace_resolution_messages_case ON beauty.marketplace_resolution_messages(case_key,created_at,id);
ALTER TABLE beauty.marketplace_resolution_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.marketplace_resolution_messages FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.marketplace_resolution_messages FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.marketplace_resolution_context(case_ref text,is_owner boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); result jsonb;
BEGIN
 IF is_owner THEN PERFORM beauty.require_owner(); END IF;
 SELECT to_jsonb(c) INTO result FROM (
  SELECT 'service-refund:'||r.id::text AS key,r.id,b.id AS source_id,'service'::text AS source,b.customer_id AS customer,p.user_id AS provider,r.status
  FROM beauty.refund_decisions r JOIN beauty.bookings b ON b.id=r.booking_id JOIN beauty.professional_profiles p ON p.id=b.professional_id
  UNION ALL
  SELECT 'service-appeal:'||a.id::text,a.id,b.id,'service',b.customer_id,p.user_id,a.status
  FROM beauty.refund_appeals a JOIN beauty.bookings b ON b.id=a.booking_id JOIN beauty.professional_profiles p ON p.id=b.professional_id
  UNION ALL
  SELECT 'service-dispute:'||d.id::text,d.id,b.id,'service',b.customer_id,p.user_id,d.status
  FROM beauty.booking_disputes d JOIN beauty.bookings b ON b.id=d.booking_id JOIN beauty.professional_profiles p ON p.id=b.professional_id
  UNION ALL
  SELECT 'product-refund:'||r.id::text,r.id,o.id,'product',o.customer_id,p.user_id,r.status
  FROM beauty.product_order_refund_decisions r JOIN beauty.product_orders o ON o.id=r.order_id JOIN beauty.professional_profiles p ON p.id=o.professional_id
  UNION ALL
  SELECT 'academy-case:'||c.id::text,c.id,b.id,'academy',b.learner_id,b.trainer_id,c.status
  FROM beauty.academy_cases c JOIN beauty.academy_bookings b ON b.id=c.booking_id
 ) c WHERE c.key=case_ref AND (is_owner OR actor IN(c.customer,c.provider));
 IF result IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.marketplace_resolution_context(text,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.marketplace_resolution_messages(case_ref text,is_owner boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE context jsonb:=beauty.marketplace_resolution_context(case_ref,is_owner); result jsonb;
BEGIN
 IF context->>'source'='academy' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'body',m.body,'created_at',m.created_at,
   'actor_kind',CASE WHEN m.actor=(context->>'customer')::uuid THEN 'customer' WHEN m.actor=(context->>'provider')::uuid THEN 'provider' ELSE 'owner' END)
   ORDER BY m.created_at,m.id),'[]'::jsonb) INTO result FROM beauty.academy_case_messages m WHERE m.case_id=(context->>'id')::uuid;
 ELSE
  SELECT coalesce(jsonb_agg(to_jsonb(m)-'actor'-'case_key' ORDER BY m.created_at,m.id),'[]'::jsonb) INTO result
  FROM beauty.marketplace_resolution_messages m WHERE m.case_key=case_ref;
 END IF;
 RETURN jsonb_build_object('messages',result,'canSubmit',context->>'status' IN ('open','approved','queued','pending','needs_response','under_review','warning_needs_response','warning_under_review'),
 'canRequest',is_owner AND beauty.academy_actor() NOT IN((context->>'customer')::uuid,(context->>'provider')::uuid));
END $$;
CREATE FUNCTION beauty.marketplace_resolution_message(case_ref text,message text,request_evidence boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE context jsonb; actor uuid:=beauty.academy_actor(); result uuid;
BEGIN
 context:=beauty.marketplace_resolution_context(case_ref,request_evidence);
 IF request_evidence AND actor IN((context->>'customer')::uuid,(context->>'provider')::uuid)
 OR (NOT request_evidence AND actor NOT IN((context->>'customer')::uuid,(context->>'provider')::uuid))
 THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF context->>'status' NOT IN ('open','approved','queued','pending','needs_response','under_review','warning_needs_response','warning_under_review')
 OR length(trim(coalesce(message,''))) NOT BETWEEN 5 AND 2000
 THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 IF context->>'source'='academy' THEN
  RETURN beauty.academy_case_message(jsonb_build_object('action',CASE WHEN request_evidence THEN 'requestEvidence' ELSE 'caseEvidence' END,'id',context->>'id','body',message));
 END IF;
 INSERT INTO beauty.marketplace_resolution_messages(case_key,actor,actor_kind,kind,body)
 VALUES(case_ref,actor,CASE WHEN request_evidence THEN 'owner' WHEN actor=(context->>'customer')::uuid THEN 'customer' ELSE 'provider' END,
 CASE WHEN request_evidence THEN 'request' ELSE 'evidence' END,trim(message)) RETURNING id INTO result;
 INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href)
 SELECT id,'dispute_opened','Case evidence updated','Open the Resolution Centre to review the case and its evidence.','/resolution-centre'
 FROM unnest(ARRAY[(context->>'customer')::uuid,(context->>'provider')::uuid]) AS participants(id) WHERE id<>actor;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.marketplace_resolution_messages(text,boolean),beauty.marketplace_resolution_message(text,text,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.marketplace_resolution_messages(text,boolean),beauty.marketplace_resolution_message(text,text,boolean) TO beauty_app;
