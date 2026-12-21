-- A definitive processor failure requires a new audited Owner review. Unknown
-- or pending operations cannot be reopened for a fresh idempotency key.
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_refund_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_refund_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); target uuid:=(p->>'id')::uuid; b beauty.academy_bookings;
BEGIN
 IF p->>'action'<>'reopenRefund' THEN RETURN beauty.academy_manage_refund_base(p,partners,klarna); END IF;
 PERFORM beauty.require_owner();
 SELECT ab.* INTO b FROM beauty.academy_bookings ab JOIN beauty.academy_cases c ON c.booking_id=ab.id WHERE c.id=target FOR UPDATE OF ab;
 PERFORM 1 FROM beauty.academy_finance WHERE booking_id=b.id FOR UPDATE;
 IF b.id IS NULL OR actor IN (b.trainer_id,b.learner_id) OR length(trim(coalesce(p->>'reason',''))) NOT BETWEEN 5 AND 500
  OR NOT EXISTS(SELECT FROM beauty.academy_cases WHERE id=target AND kind='refund' AND status='approved')
  OR NOT EXISTS(SELECT FROM beauty.academy_refund_operations WHERE case_id=target AND status IN ('failed','canceled'))
  OR EXISTS(SELECT FROM beauty.academy_refund_operations WHERE case_id=target AND status IN ('queued','pending'))
 THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 UPDATE beauty.academy_cases SET status='open',approved_refund_pence=NULL,resolution=p->>'reason' WHERE id=target;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'refund_reopened',target,p->>'reason');
 RETURN target;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;
DO $$ DECLARE old text; updated text; BEGIN
 SELECT pg_get_functiondef('beauty.academy_refund_operation_result(uuid,text,text,integer,text)'::regprocedure) INTO old;
 updated:=replace(old,$old$IF op.status='succeeded' THEN RETURN; END IF;$old$,$new$IF op.status='succeeded' OR (op.status IN ('failed','canceled') AND result='pending') THEN RETURN; END IF;$new$);
 IF old=updated THEN RAISE EXCEPTION 'REFUND_TERMINAL_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
END $$;

-- Suspension immediately hides an organisation course from new discovery, while
-- its participants retain course and support records. Booking still locks and
-- rechecks the instructor separately.
ALTER FUNCTION beauty.academy_overview(boolean,boolean,boolean) RENAME TO academy_overview_visibility_base;
REVOKE ALL ON FUNCTION beauty.academy_overview_visibility_base(boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.academy_overview(is_owner boolean,existing boolean,partners boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); data jsonb;
BEGIN
 data:=beauty.academy_overview_visibility_base(is_owner,existing,partners);
 RETURN jsonb_set(data,'{courses}',coalesce((SELECT jsonb_agg(course) FROM jsonb_array_elements(data->'courses') course
 WHERE is_owner OR course->>'trainer_id'=actor::text
 OR EXISTS(SELECT FROM beauty.academy_bookings b WHERE b.course_id=(course->>'id')::uuid AND actor IN(b.trainer_id,b.learner_id))
 OR NOT EXISTS(SELECT FROM beauty.academy_trainers t WHERE t.user_id=(course->>'trainer_id')::uuid AND t.kind='partner')
 OR EXISTS(SELECT FROM beauty.academy_instructors i WHERE i.id=(course->>'instructor_id')::uuid AND i.organisation_id=(course->>'trainer_id')::uuid AND i.status='verified' AND i.verified_until>(course->>'ends_at')::timestamptz)), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION beauty.academy_overview(boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_overview(boolean,boolean,boolean) TO beauty_app;
