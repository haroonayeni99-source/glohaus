-- Additive correction; do not modify the previously rehearsed payment migration.
-- A complaint and a release acquire the booking lock first, then the finance lock.
CREATE FUNCTION beauty.academy_case_hold() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM beauty.academy_bookings WHERE id=NEW.booking_id FOR UPDATE;
 PERFORM 1 FROM beauty.academy_finance WHERE booking_id=NEW.booking_id FOR UPDATE;
 IF NEW.status IN ('open','approved') THEN
  UPDATE beauty.academy_finance SET settlement='review'
  WHERE booking_id=NEW.booking_id AND settlement NOT IN ('refunded','refunding');
 ELSIF NOT EXISTS(SELECT FROM beauty.academy_cases WHERE booking_id=NEW.booking_id AND status IN ('open','approved')) THEN
  -- An uncertain transfer must be reconciled, never reset for a fresh attempt.
  UPDATE beauty.academy_finance SET settlement='held' WHERE booking_id=NEW.booking_id
  AND settlement='review' AND approved_at IS NULL AND transfer_id IS NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER academy_case_hold AFTER INSERT OR UPDATE OF status ON beauty.academy_cases
 FOR EACH ROW EXECUTE FUNCTION beauty.academy_case_hold();
REVOKE ALL ON FUNCTION beauty.academy_case_hold() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;

CREATE OR REPLACE FUNCTION beauty.academy_settlement(target uuid,action text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b beauty.academy_bookings; f beauty.academy_finance; dest text; expected text;
BEGIN
 PERFORM beauty.require_owner();
 SELECT * INTO STRICT b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 expected:=CASE action WHEN 'refund' THEN 'refunding' WHEN 'payout' THEN 'transferring' END;
 IF expected IS NULL OR f.paid=0 OR NOT (f.settlement IN ('held',expected) OR (action='refund' AND f.settlement='review' AND f.transfer_id IS NULL AND f.approved_at IS NULL)) OR
 f.approved_at<=now()-interval '23 hours' OR EXISTS (
 SELECT FROM beauty.academy_cases WHERE booking_id=target AND (status='open' OR (status='approved' AND (action='payout' OR kind='dispute'))))
 THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 IF action='refund' THEN
  IF NOT EXISTS (SELECT FROM beauty.academy_cases WHERE booking_id=target AND kind='refund' AND status='approved')
  THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 ELSE
  SELECT a.stripe_account_id INTO dest FROM beauty.professional_payment_accounts a
  JOIN beauty.professional_profiles p ON p.id=a.professional_id JOIN beauty.users u ON u.id=p.user_id
  JOIN beauty.academy_trainers t ON t.user_id=u.id
  WHERE u.id=b.trainer_id AND u.status='active' AND u.deleted_at IS NULL
  AND (u.restricted_until IS NULL OR u.restricted_until<=now()) AND a.charges_enabled AND t.status='verified' AND t.verified_until>now();
  IF dest IS NULL OR (f.destination IS NOT NULL AND f.destination<>dest) OR f.paid<>f.gross OR b.status<>'completed'
  OR b.attendance IS DISTINCT FROM 'attended'
  OR NOT EXISTS(SELECT FROM beauty.academy_courses WHERE id=b.course_id AND ends_at<=now()-interval '24 hours')
  THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 END IF;
 UPDATE beauty.academy_finance SET approved_by=coalesce(approved_by,beauty.auth_id()),approved_at=coalesce(approved_at,now()),
 destination=dest,settlement=expected WHERE booking_id=target;
 RETURN jsonb_build_object('amount',f.gross-f.fee,'destination',dest,'receipts',
 (SELECT jsonb_agg(jsonb_build_object('intent',intent,'amount',amount) ORDER BY intent)
 FROM beauty.academy_receipts WHERE booking_id=target AND accepted AND NOT refunded));
END $$;

-- Called inside the same worker transaction as the Stripe transfer and its result.
-- Complaints serialize on the same booking row. Once a transfer has won that
-- lock, a later complaint requires recovery; it must never be labelled held.
CREATE FUNCTION beauty.academy_release_plan(target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b beauty.academy_bookings; f beauty.academy_finance;
BEGIN
 SELECT * INTO STRICT b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 IF f.settlement<>'transferring' OR f.approved_at IS NULL OR f.approved_at<=now()-interval '23 hours'
 OR f.destination IS NULL OR f.transfer_id IS NOT NULL OR f.paid<>f.gross OR b.status<>'completed'
 OR b.attendance IS DISTINCT FROM 'attended'
 OR NOT EXISTS(SELECT FROM beauty.academy_courses WHERE id=b.course_id AND ends_at<=now()-interval '24 hours')
 OR EXISTS(SELECT FROM beauty.academy_cases WHERE booking_id=target AND status IN ('open','approved'))
 OR NOT EXISTS(SELECT FROM beauty.academy_trainers t JOIN beauty.users u ON u.id=t.user_id
   JOIN beauty.professional_profiles p ON p.user_id=u.id
   JOIN beauty.professional_payment_accounts a ON a.professional_id=p.id
   WHERE t.user_id=b.trainer_id AND t.status='verified' AND t.verified_until>now()
   AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())
   AND a.stripe_account_id=f.destination)
 THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('amount',f.gross-f.fee,'destination',f.destination,'receipts',
 (SELECT jsonb_agg(jsonb_build_object('intent',intent,'amount',amount) ORDER BY intent)
 FROM beauty.academy_receipts WHERE booking_id=target AND accepted AND NOT refunded));
END $$;
REVOKE ALL ON FUNCTION beauty.academy_release_plan(uuid) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_release_plan(uuid) TO beauty_payment_worker;
