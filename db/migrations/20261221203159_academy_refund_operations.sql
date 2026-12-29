-- Test-only financial adapters remain closed on the production target.
ALTER TABLE beauty.academy_receipts ADD COLUMN stripe_charge_id text,
 ADD COLUMN stripe_balance_transaction_id text,ADD COLUMN provider_fee_pence integer CHECK(provider_fee_pence>=0),
 ADD COLUMN stripe_available_at timestamptz,ADD COLUMN stripe_settlement_status text NOT NULL DEFAULT 'unconfirmed'
 CHECK(stripe_settlement_status IN ('unconfirmed','pending','available'));
ALTER TABLE beauty.academy_finance ADD COLUMN last_reconciled_at timestamptz,
 ADD COLUMN transfer_amount_pence integer CHECK(transfer_amount_pence>0),
 ADD COLUMN refunded_pence integer NOT NULL DEFAULT 0 CHECK(refunded_pence BETWEEN 0 AND paid),
 ADD COLUMN provider_refunded_pence integer NOT NULL DEFAULT 0 CHECK(provider_refunded_pence>=0);
ALTER TABLE beauty.academy_cases ADD COLUMN approved_refund_pence integer CHECK(approved_refund_pence>0),
 ADD COLUMN decision_version integer NOT NULL DEFAULT 0;
CREATE TABLE beauty.academy_refund_operations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),case_id uuid NOT NULL REFERENCES beauty.academy_cases,
 booking_id uuid NOT NULL REFERENCES beauty.academy_bookings,decision_version integer NOT NULL,
 intent text NOT NULL REFERENCES beauty.academy_receipts,amount integer NOT NULL CHECK(amount>0),
 provider_recovery_pence integer NOT NULL CHECK(provider_recovery_pence>=0 AND provider_recovery_pence<=amount),
 created_at timestamptz NOT NULL DEFAULT now(),status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','pending','succeeded','failed','canceled')),
 refund_id text UNIQUE,initiated_at timestamptz,recovery_status text CHECK(recovery_status IN ('recovered','shortfall','unknown')),
 reversal_id text,UNIQUE(case_id,decision_version,intent)
);
ALTER TABLE beauty.academy_refund_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_refund_operations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_refund_operations FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;

ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_operations_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_operations_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result uuid; b beauty.academy_bookings; f beauty.academy_finance; ac beauty.academy_cases;
 actor uuid:=beauty.academy_actor(); amount integer;
BEGIN
 IF p->>'action'='resolve' THEN
  PERFORM beauty.require_owner();
  PERFORM 1 FROM beauty.academy_bookings locked_booking JOIN beauty.academy_cases c ON c.booking_id=locked_booking.id WHERE c.id=(p->>'id')::uuid FOR UPDATE OF locked_booking;
 END IF;
 IF p->>'action'='case' THEN
  SELECT * INTO b FROM beauty.academy_bookings WHERE id=(p->>'id')::uuid AND learner_id=actor AND status IN ('confirmed','completed','cancelled') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  IF p->>'kind' NOT IN ('refund','dispute') OR length(trim(coalesce(p->>'reason',''))) NOT BETWEEN 5 AND 500
  THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
  SELECT * INTO ac FROM beauty.academy_cases WHERE booking_id=b.id AND kind=p->>'kind' FOR UPDATE;
  IF FOUND THEN
   IF ac.status IN ('rejected','resolved') THEN
    UPDATE beauty.academy_cases SET status='open',reason=p->>'reason',resolution=NULL,approved_refund_pence=NULL,created_at=now() WHERE id=ac.id;
    INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'case_reopened',ac.id,p->>'reason');
   END IF;
   RETURN ac.id;
  END IF;
 ELSIF p->>'action'='resolve' AND p->>'status'='approved' THEN
  PERFORM beauty.require_owner();
  SELECT ab.* INTO b FROM beauty.academy_bookings ab JOIN beauty.academy_cases c ON c.booking_id=ab.id WHERE c.id=(p->>'id')::uuid FOR UPDATE OF ab;
  SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=b.id FOR UPDATE;
  amount:=coalesce((p->>'refund_pence')::integer,f.paid-f.refunded_pence);
  IF amount<=0 OR amount>f.paid-coalesce((SELECT sum(r.amount) FROM beauty.academy_refund_operations r WHERE r.booking_id=b.id AND r.status IN ('queued','pending','succeeded')),0)
  THEN RAISE EXCEPTION 'INVALID_REFUND_AMOUNT' USING ERRCODE='22023'; END IF;
 END IF;
 result:=beauty.academy_manage_operations_base(p,partners,klarna);
 IF amount IS NOT NULL THEN
  UPDATE beauty.academy_cases SET approved_refund_pence=amount,decision_version=decision_version+1 WHERE id=result AND kind='refund';
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;

CREATE FUNCTION beauty.academy_prepare_refunds(target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b beauty.academy_bookings; f beauty.academy_finance; ac beauty.academy_cases; receipt record;
 remaining integer; portion integer; allocated integer; previous_fee integer; next_fee integer;
BEGIN
 PERFORM beauty.require_owner();
 SELECT * INTO STRICT b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 SELECT * INTO ac FROM beauty.academy_cases WHERE booking_id=target AND kind='refund' AND status='approved' FOR UPDATE;
 IF NOT FOUND OR ac.approved_refund_pence IS NULL OR beauty.academy_actor() IN (b.learner_id,b.trainer_id)
 THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT FROM beauty.academy_refund_operations WHERE case_id=ac.id AND decision_version=ac.decision_version) THEN
  remaining:=ac.approved_refund_pence;
  SELECT coalesce(sum(amount),0) INTO allocated FROM beauty.academy_refund_operations WHERE booking_id=target AND status IN ('queued','pending','succeeded');
  IF remaining>f.paid-allocated THEN RAISE EXCEPTION 'INVALID_REFUND_AMOUNT' USING ERRCODE='22023'; END IF;
  FOR receipt IN SELECT r.*,r.amount-coalesce((SELECT sum(o.amount) FROM beauty.academy_refund_operations o WHERE o.intent=r.intent AND o.status IN ('queued','pending','succeeded')),0) AS available
   FROM beauty.academy_receipts r WHERE r.booking_id=target AND r.accepted ORDER BY r.received_at,r.intent FOR UPDATE OF r LOOP
   portion:=least(remaining,receipt.available);
   IF portion>0 THEN
    previous_fee:=round(f.fee::numeric*allocated/f.gross);
    next_fee:=round(f.fee::numeric*(allocated+portion)/f.gross);
    INSERT INTO beauty.academy_refund_operations(case_id,booking_id,decision_version,intent,amount,provider_recovery_pence)
    VALUES(ac.id,target,ac.decision_version,receipt.intent,portion,portion-(next_fee-previous_fee));
    allocated:=allocated+portion;remaining:=remaining-portion;
   END IF;
   EXIT WHEN remaining=0;
  END LOOP;
  IF remaining<>0 THEN RAISE EXCEPTION 'REFUND_RECEIPTS_MISMATCH'; END IF;
 END IF;
 UPDATE beauty.academy_finance SET settlement='refunding' WHERE booking_id=target;
 RETURN jsonb_build_object('operations',(SELECT jsonb_agg(jsonb_build_object(
  'id',o.id,'intent',o.intent,'amount',o.amount,'status',o.status,'approvedAt',o.created_at,'transferId',f.transfer_id,
  'recoveryPence',o.provider_recovery_pence,'needsRecovery',f.transfer_id IS NOT NULL OR f.approved_at IS NOT NULL
 ) ORDER BY o.created_at,o.id) FROM beauty.academy_refund_operations o WHERE o.case_id=ac.id AND o.decision_version=ac.decision_version));
END $$;
REVOKE ALL ON FUNCTION beauty.academy_prepare_refunds(uuid) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_prepare_refunds(uuid) TO beauty_app;

CREATE FUNCTION beauty.academy_refund_operation_result(operation uuid,intent_ref text,refund_ref text,pence integer,result text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE op beauty.academy_refund_operations; target uuid; total integer; fee_adjustment integer;
BEGIN
 SELECT booking_id INTO STRICT target FROM beauty.academy_refund_operations WHERE id=operation;
 PERFORM 1 FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 PERFORM 1 FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 SELECT * INTO STRICT op FROM beauty.academy_refund_operations WHERE id=operation FOR UPDATE;
 IF op.intent<>intent_ref OR op.amount<>pence OR (op.refund_id IS NOT NULL AND op.refund_id<>refund_ref)
  OR result NOT IN ('pending','succeeded','failed','canceled') THEN RAISE EXCEPTION 'REFUND_MISMATCH'; END IF;
 IF op.status='succeeded' THEN RETURN; END IF;
 UPDATE beauty.academy_refund_operations SET status=result,refund_id=refund_ref,initiated_at=coalesce(initiated_at,now()) WHERE id=operation;
 SELECT coalesce(sum(amount),0) INTO total FROM beauty.academy_refund_operations WHERE booking_id=target AND status='succeeded';
 SELECT round(fee::numeric*total/gross) INTO fee_adjustment FROM beauty.academy_finance WHERE booking_id=target;
 UPDATE beauty.academy_finance SET refunded_pence=total,provider_refunded_pence=total-fee_adjustment WHERE booking_id=target;
 IF NOT EXISTS(SELECT FROM beauty.academy_refund_operations WHERE case_id=op.case_id AND decision_version=op.decision_version AND status<>'succeeded') THEN
  UPDATE beauty.academy_cases SET status='resolved' WHERE id=op.case_id;
 END IF;
 UPDATE beauty.academy_finance f SET settlement=CASE WHEN total=f.paid THEN 'refunded'
  WHEN EXISTS(SELECT FROM beauty.academy_refund_operations WHERE booking_id=target AND status IN ('queued','pending')) THEN 'refunding'
  WHEN EXISTS(SELECT FROM beauty.academy_cases WHERE booking_id=target AND status IN ('open','approved')) OR result IN ('failed','canceled') THEN 'review'
  WHEN f.transfer_id IS NOT NULL THEN 'transferred' WHEN f.approved_at IS NOT NULL THEN 'review' ELSE 'held' END WHERE booking_id=target;
END $$;
CREATE FUNCTION beauty.academy_refund_recovery(operation uuid,result text,pence integer,reversal_ref text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE beauty.academy_refund_operations SET recovery_status=result,reversal_id=reversal_ref
 WHERE id=operation AND provider_recovery_pence=pence AND result IN ('recovered','shortfall','unknown')
 AND (recovery_status IS DISTINCT FROM 'recovered' OR (result='recovered' AND reversal_id=reversal_ref));
 IF NOT FOUND AND NOT EXISTS(SELECT FROM beauty.academy_refund_operations WHERE id=operation AND recovery_status='recovered')
 THEN RAISE EXCEPTION 'RECOVERY_MISMATCH'; END IF;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_refund_operation_result(uuid,text,text,integer,text),beauty.academy_refund_recovery(uuid,text,integer,text) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_refund_operation_result(uuid,text,text,integer,text),beauty.academy_refund_recovery(uuid,text,integer,text) TO beauty_payment_worker;

-- Keep the existing payout path and immutable commercial snapshot; only the
-- provider share of confirmed refunds reduces the eligible remainder.
DO $$ DECLARE routine text; old text; updated text; BEGIN
 FOREACH routine IN ARRAY ARRAY['academy_settlement(uuid,text)','academy_release_plan(uuid)'] LOOP
  SELECT pg_get_functiondef(('beauty.'||routine)::regprocedure) INTO old;
  updated:=replace(old,'f.gross-f.fee','(f.gross-f.fee-f.provider_refunded_pence)');
  IF old=updated THEN RAISE EXCEPTION 'REFUND_RELEASE_PATCH_MISMATCH'; END IF;
  updated:=replace(updated,$match$jsonb_build_object('intent',intent,'amount',amount)$match$,$replacement$jsonb_build_object('intent',intent,'amount',amount,'refundedPence',coalesce((SELECT sum(o.amount) FROM beauty.academy_refund_operations o WHERE o.intent=academy_receipts.intent AND o.status='succeeded'),0))$replacement$);
  IF routine='academy_settlement(uuid,text)' THEN
   updated:=replace(updated,'destination=dest,settlement=expected WHERE', $patch$destination=dest,settlement=expected,transfer_amount_pence=CASE WHEN action='payout' THEN coalesce(transfer_amount_pence,(f.gross-f.fee-f.provider_refunded_pence)) ELSE transfer_amount_pence END WHERE$patch$);
  END IF;
  EXECUTE updated;
 END LOOP;
 SELECT pg_get_functiondef('beauty.academy_transfer_result(uuid,text,text,integer)'::regprocedure) INTO old;
 updated:=replace(old,'gross-fee=net','coalesce(transfer_amount_pence,gross-fee-provider_refunded_pence)=net');
 updated:=replace(updated,$old$settlement IN('transferring','transferred','review')$old$,$new$settlement IN('transferring','transferred','review','refunding','refunded')$new$);
 updated:=replace(updated,$old$WHEN settlement='review' THEN 'review'$old$,$new$WHEN settlement IN ('review','refunding','refunded') THEN settlement$new$);
 IF old=updated THEN RAISE EXCEPTION 'REFUND_TRANSFER_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
END $$;

CREATE OR REPLACE FUNCTION beauty.academy_payment_summary(target uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('pricePence',f.gross,'paidPence',f.paid,'balancePence',f.gross-f.paid,'balanceDueAt',f.due_at,
 'settlement',f.settlement,'feePence',CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN f.fee END,
 'refundedPence',f.refunded_pence,'providerPence',CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN f.gross-f.fee-f.provider_refunded_pence END,'expectedReleaseAt',c.ends_at+interval '24 hours',
 'stripeSettlementStatus',(SELECT CASE WHEN bool_and(stripe_settlement_status='available') THEN 'available' WHEN bool_or(stripe_settlement_status='pending') THEN 'pending' ELSE 'unconfirmed' END FROM beauty.academy_receipts WHERE booking_id=target),'processingFeePence',CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN (SELECT sum(provider_fee_pence) FROM beauty.academy_receipts WHERE booking_id=target) END,'stripeTransferStatus',CASE WHEN f.transfer_id IS NOT NULL THEN 'transferred' ELSE 'not_transferred' END,'bankPayoutStatus','unconfirmed',
 'refunds',coalesce((SELECT jsonb_agg(jsonb_build_object('amountPence',r.amount,'status',r.status,'initiatedAt',r.initiated_at,'recoveryStatus',
  CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN r.recovery_status END) ORDER BY r.created_at)
  FROM beauty.academy_refund_operations r WHERE r.booking_id=target),'[]'::jsonb))
 FROM beauty.academy_finance f JOIN beauty.academy_bookings b ON b.id=f.booking_id JOIN beauty.academy_courses c ON c.id=b.course_id WHERE f.booking_id=target
$$;

CREATE TABLE beauty.academy_case_messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),case_id uuid NOT NULL REFERENCES beauty.academy_cases,
 actor uuid NOT NULL REFERENCES beauty.users,kind text NOT NULL CHECK(kind IN ('evidence','request')),
 body text NOT NULL CHECK(length(trim(body)) BETWEEN 5 AND 2000),created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE beauty.academy_case_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_case_messages FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_case_messages FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_case_message(p jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); b beauty.academy_bookings; ac beauty.academy_cases; result uuid;
BEGIN
 SELECT ab.* INTO b FROM beauty.academy_bookings ab JOIN beauty.academy_cases c ON c.booking_id=ab.id WHERE c.id=(p->>'id')::uuid FOR UPDATE OF ab;
 SELECT * INTO ac FROM beauty.academy_cases WHERE id=(p->>'id')::uuid;
 IF ac.id IS NULL OR ac.status NOT IN ('open','approved') OR length(trim(coalesce(p->>'body',''))) NOT BETWEEN 5 AND 2000
 THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 IF p->>'action'='requestEvidence' THEN
  PERFORM beauty.require_owner();
  IF actor IN (b.learner_id,b.trainer_id) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 ELSIF p->>'action'<>'caseEvidence' OR actor NOT IN (b.learner_id,b.trainer_id)
 THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 INSERT INTO beauty.academy_case_messages(case_id,actor,kind,body)
 VALUES(ac.id,actor,CASE WHEN p->>'action'='requestEvidence' THEN 'request' ELSE 'evidence' END,p->>'body') RETURNING id INTO result;
 INSERT INTO beauty.academy_audit(actor,action,target) VALUES(actor,p->>'action',ac.id);
 INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href)
 SELECT id,'dispute_opened','Academy case updated','Open your booking to review the case and provide evidence.','/academy/bookings'
 FROM unnest(ARRAY[b.learner_id,b.trainer_id]) AS u(id) WHERE id<>actor;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_case_message(jsonb) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_case_message(jsonb) TO beauty_app;
CREATE FUNCTION beauty.academy_case_acknowledge() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='INSERT' OR (NEW.status='open' AND OLD.status IS DISTINCT FROM 'open') THEN
  INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href)
  SELECT b.learner_id,'dispute_opened','Academy case received','We aim to review your case within 24 hours and decide straightforward cases within 48 hours.','/academy/bookings' FROM beauty.academy_bookings b WHERE b.id=NEW.booking_id;
  INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href)
  SELECT b.trainer_id,'dispute_opened','Academy case needs evidence','Open the booking to review the issue and provide evidence. Affected unreleased earnings are under review.','/academy/bookings' FROM beauty.academy_bookings b WHERE b.id=NEW.booking_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER academy_case_acknowledge AFTER INSERT OR UPDATE OF status ON beauty.academy_cases FOR EACH ROW EXECUTE FUNCTION beauty.academy_case_acknowledge();
REVOKE ALL ON FUNCTION beauty.academy_case_acknowledge() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
ALTER FUNCTION beauty.academy_overview(boolean,boolean,boolean) RENAME TO academy_overview_communications_base;
REVOKE ALL ON FUNCTION beauty.academy_overview_communications_base(boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.academy_overview(is_owner boolean,existing boolean,partners boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); data jsonb;
BEGIN
 data:=beauty.academy_overview_communications_base(is_owner,existing,partners);
 RETURN data||jsonb_build_object('cases',coalesce((SELECT jsonb_agg(to_jsonb(c)||jsonb_build_object(
  'review_due_at',c.created_at+interval '24 hours','decision_due_at',c.created_at+interval '48 hours',
  'messages',coalesce((SELECT jsonb_agg(to_jsonb(m)-'actor' ORDER BY m.created_at) FROM beauty.academy_case_messages m WHERE m.case_id=c.id),'[]'::jsonb)) ORDER BY c.created_at DESC)
  FROM beauty.academy_cases c JOIN beauty.academy_bookings b ON b.id=c.booking_id WHERE is_owner OR actor IN (b.learner_id,b.trainer_id)),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION beauty.academy_overview(boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_overview(boolean,boolean,boolean) TO beauty_app;

CREATE FUNCTION beauty.academy_reconciliation_plan(target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE beauty.academy_finance SET last_reconciled_at=now() WHERE booking_id=target;
 RETURN (SELECT jsonb_build_object('destination',f.destination,'transferAmount',f.transfer_amount_pence,'transferId',f.transfer_id,
 'operations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'intent',o.intent,'amount',o.amount,'refundId',o.refund_id,'recoveryStatus',o.recovery_status,'recoveryPence',o.provider_recovery_pence)) FROM beauty.academy_refund_operations o WHERE o.booking_id=target),'[]'::jsonb))
 FROM beauty.academy_finance f WHERE f.booking_id=target);
END $$;
CREATE FUNCTION beauty.academy_reconciliation_targets() RETURNS SETOF uuid
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT f.booking_id FROM beauty.academy_finance f WHERE (f.approved_at IS NOT NULL AND f.transfer_id IS NULL)
 OR EXISTS(SELECT FROM beauty.academy_refund_operations o WHERE o.booking_id=f.booking_id AND (o.status IN ('queued','pending') OR o.recovery_status='unknown'))
 ORDER BY f.last_reconciled_at NULLS FIRST,f.booking_id LIMIT 20
$$;
REVOKE ALL ON FUNCTION beauty.academy_reconciliation_plan(uuid),beauty.academy_reconciliation_targets() FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_reconciliation_plan(uuid),beauty.academy_reconciliation_targets() TO beauty_payment_worker;


CREATE FUNCTION beauty.academy_receipt_processor_result(intent_ref text,charge_ref text,balance_ref text,charged integer,fee integer,available_at timestamptz,result text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE beauty.academy_receipts SET stripe_charge_id=charge_ref,stripe_balance_transaction_id=balance_ref,
 provider_fee_pence=fee,stripe_available_at=available_at,stripe_settlement_status=result
 WHERE intent=intent_ref AND amount=charged AND result IN ('pending','available') AND fee>=0
 AND (stripe_charge_id IS NULL OR stripe_charge_id=charge_ref)
 AND (stripe_balance_transaction_id IS NULL OR stripe_balance_transaction_id=balance_ref);
 IF NOT FOUND THEN RAISE EXCEPTION 'PROCESSOR_RECEIPT_MISMATCH'; END IF;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_receipt_processor_result(text,text,text,integer,integer,timestamptz,text) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_receipt_processor_result(text,text,text,integer,integer,timestamptz,text) TO beauty_payment_worker;
DO $$ DECLARE old text; updated text; BEGIN
 SELECT pg_get_functiondef('beauty.academy_reconciliation_plan(uuid)'::regprocedure) INTO old;
 updated:=replace(old,$old$'operations',coalesce($old$,$new$'receipts',(SELECT jsonb_agg(jsonb_build_object('intent',r.intent,'amount',r.amount)) FROM beauty.academy_receipts r WHERE r.booking_id=target),'operations',coalesce($new$);
 IF old=updated THEN RAISE EXCEPTION 'PROCESSOR_RECONCILIATION_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_reconciliation_targets()'::regprocedure) INTO old;
 updated:=replace(old,$old$WHERE (f.approved_at IS NOT NULL$old$,$new$WHERE EXISTS(SELECT FROM beauty.academy_receipts r WHERE r.booking_id=f.booking_id AND r.stripe_settlement_status<>'available') OR (f.approved_at IS NOT NULL$new$);
 IF old=updated THEN RAISE EXCEPTION 'PROCESSOR_RECONCILIATION_TARGET_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
END $$;
