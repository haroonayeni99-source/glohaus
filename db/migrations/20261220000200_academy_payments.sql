-- Private Academy ledger. No changes to salon prices, commissions or payout settings.
CREATE TABLE beauty.academy_finance (
 booking_id uuid PRIMARY KEY REFERENCES beauty.academy_bookings(id),
 gross integer NOT NULL CHECK(gross > 0),
 first_amount integer NOT NULL CHECK(first_amount BETWEEN 1 AND gross),
 commission_rate smallint NOT NULL CHECK(commission_rate IN (15,25)),
 fee integer GENERATED ALWAYS AS ((gross::bigint*commission_rate+50)/100) STORED,
 due_at timestamptz,
 paid integer NOT NULL DEFAULT 0 CHECK(paid BETWEEN 0 AND gross),
 settlement text NOT NULL DEFAULT 'held' CHECK(settlement IN ('held','refunding','refunded','transferring','transferred','review')),
 approved_by text, approved_at timestamptz, destination text, transfer_id text UNIQUE,
 reminder_stage smallint NOT NULL DEFAULT 0
);
CREATE TABLE beauty.academy_receipts (
 intent text PRIMARY KEY,
 session_id text UNIQUE NOT NULL,
 booking_id uuid NOT NULL REFERENCES beauty.academy_finance,
 amount integer NOT NULL CHECK(amount>0),
 accepted boolean NOT NULL,
 received_at timestamptz NOT NULL DEFAULT now(),
 refund_id text UNIQUE, refunded boolean NOT NULL DEFAULT false
);
CREATE INDEX academy_receipt_booking ON beauty.academy_receipts(booking_id);
ALTER TABLE beauty.academy_finance ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_finance FORCE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_receipts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_finance,beauty.academy_receipts FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;

CREATE FUNCTION beauty.academy_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE course beauty.academy_courses;
BEGIN
 SELECT * INTO STRICT course FROM beauty.academy_courses WHERE id=NEW.course_id;
 IF NEW.source IS NULL OR NEW.source NOT IN ('trainer','platform') OR
    (NEW.payment_option='deposit' AND (course.deposit_pence IS NULL OR course.deposit_pence>=course.price_pence OR course.starts_at<=now()+interval '24 hours')) THEN
  RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';
 END IF;
 INSERT INTO beauty.academy_finance(booking_id,gross,first_amount,commission_rate,due_at)
 VALUES(NEW.id,course.price_pence,CASE WHEN NEW.payment_option='deposit' THEN course.deposit_pence ELSE course.price_pence END,
 CASE WHEN NEW.source='trainer' THEN 15 ELSE 25 END,
 CASE WHEN NEW.payment_option='deposit' THEN course.starts_at-interval '24 hours' END);
 RETURN NEW;
END $$;
CREATE TRIGGER academy_snapshot AFTER INSERT ON beauty.academy_bookings FOR EACH ROW EXECUTE FUNCTION beauty.academy_snapshot();

CREATE FUNCTION beauty.academy_check_paid() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.status IN ('confirmed','completed') AND NOT EXISTS (
  SELECT FROM beauty.academy_finance WHERE booking_id=NEW.id AND settlement='held'
  AND paid>=CASE WHEN NEW.status='confirmed' THEN first_amount ELSE gross END
 ) THEN RAISE EXCEPTION 'PAYMENT_REQUIRED'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER academy_check_paid BEFORE UPDATE OF status ON beauty.academy_bookings FOR EACH ROW EXECUTE FUNCTION beauty.academy_check_paid();

CREATE FUNCTION beauty.academy_payment_summary(target uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('pricePence',gross,'paidPence',paid,'balancePence',gross-paid,'balanceDueAt',due_at,
 'settlement',settlement,'feePence',CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN fee END)
 FROM beauty.academy_finance f JOIN beauty.academy_bookings b ON b.id=f.booking_id WHERE booking_id=target
$$;

CREATE FUNCTION beauty.academy_quote(target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b beauty.academy_bookings; f beauty.academy_finance; deadline timestamptz;
BEGIN
 SELECT * INTO b FROM beauty.academy_bookings WHERE id=target AND learner_id IN (
 SELECT id FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active' AND deleted_at IS NULL) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target;
 deadline:=CASE WHEN b.status='pending' THEN least(b.expires_at,f.due_at) ELSE f.due_at END;
 IF deadline IS NULL OR deadline<=now() OR f.settlement<>'held' OR f.paid=f.gross OR
 NOT ((b.status='pending' AND b.expires_at IS NOT NULL AND f.paid=0) OR (b.status='confirmed' AND f.paid=f.first_amount)) OR
 NOT EXISTS(SELECT FROM beauty.academy_trainers WHERE user_id=b.trainer_id AND status='verified' AND verified_until>now()) OR
 EXISTS(SELECT FROM beauty.academy_cases WHERE booking_id=target AND status IN('open','approved')) THEN
 RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('amount',CASE WHEN f.paid=0 THEN f.first_amount ELSE f.gross-f.paid END,
 'stage',CASE WHEN f.paid=0 THEN 'initial' ELSE 'balance' END,'method',b.payment_option,'deadline',floor(extract(epoch FROM deadline)));
END $$;

-- A paid session outside its seat hold must be refunded, never silently rebooked.
CREATE FUNCTION beauty.academy_record_payment(target uuid,stage text,amount_paid integer,session_ref text,intent_ref text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b beauty.academy_bookings; f beauty.academy_finance; r beauty.academy_receipts; valid boolean;
BEGIN
 SELECT * INTO STRICT b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 SELECT * INTO r FROM beauty.academy_receipts WHERE intent=intent_ref;
 IF FOUND THEN
  IF (r.booking_id,r.amount,r.session_id) IS DISTINCT FROM (target,amount_paid,session_ref) THEN RAISE EXCEPTION 'RECEIPT_MISMATCH'; END IF;
  RETURN CASE WHEN r.accepted OR r.refunded THEN 'seen' WHEN r.received_at<now()-interval '23 hours' THEN 'review' ELSE 'refund' END;
 END IF;
 valid:=f.settlement='held' AND (f.due_at IS NULL OR f.due_at>now()) AND (
  (stage='initial' AND b.status='pending' AND b.expires_at>now() AND f.paid=0 AND amount_paid=f.first_amount) OR
  (stage='balance' AND b.status='confirmed' AND f.paid=f.first_amount AND amount_paid=f.gross-f.paid))
  AND EXISTS(SELECT FROM beauty.academy_trainers WHERE user_id=b.trainer_id AND status='verified' AND verified_until>now())
  AND NOT EXISTS(SELECT FROM beauty.academy_cases WHERE booking_id=target AND status IN('open','approved'));
 INSERT INTO beauty.academy_receipts(intent,session_id,booking_id,amount,accepted) VALUES(intent_ref,session_ref,target,amount_paid,valid IS TRUE);
 IF valid IS NOT TRUE THEN RETURN 'refund'; END IF;
 UPDATE beauty.academy_finance SET paid=paid+amount_paid WHERE booking_id=target;
 IF stage='initial' THEN UPDATE beauty.academy_bookings SET status='confirmed',expires_at=NULL WHERE id=target; END IF;
 RETURN 'accepted';
END $$;

CREATE FUNCTION beauty.academy_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sent integer;
BEGIN
 -- Serialize against payment capture before releasing a held seat.
 UPDATE beauty.academy_bookings SET status='cancelled'
 WHERE status='pending' AND expires_at<=now();
 WITH expired AS (
   SELECT b.id FROM beauty.academy_bookings b JOIN beauty.academy_finance f ON f.booking_id=b.id
   WHERE b.status='confirmed' AND f.due_at<=now() AND f.paid<f.gross AND f.settlement='held'
   ORDER BY b.id FOR UPDATE OF b,f SKIP LOCKED
 ), cancelled AS (
   UPDATE beauty.academy_bookings SET status='cancelled' WHERE id IN (SELECT id FROM expired)
   RETURNING id,learner_id
 ), reviews AS (
   INSERT INTO beauty.academy_cases(booking_id,kind,reason)
   SELECT id,'refund','Balance overdue. Review the deposit and cancellation terms.' FROM cancelled
   ON CONFLICT(booking_id,kind) DO UPDATE SET status='open',resolution=NULL WHERE academy_cases.status='rejected'
 )
 INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href)
 SELECT learner_id,'booking_reminder','Academy booking cancelled',
 'The balance deadline passed. Your deposit is under review. Contact support if you have already paid.','/academy/bookings' FROM cancelled;
 WITH due AS (
  UPDATE beauty.academy_finance f SET reminder_stage=CASE WHEN f.due_at<=now()+interval '2 hours' THEN 2 ELSE 1 END
  FROM beauty.academy_bookings b WHERE b.id=f.booking_id AND b.status='confirmed' AND f.settlement='held' AND f.paid<f.gross
  AND f.due_at>now() AND f.due_at<=now()+interval '24 hours'
  AND (f.reminder_stage=0 OR (f.reminder_stage=1 AND f.due_at<=now()+interval '2 hours'))
  AND NOT EXISTS (SELECT FROM beauty.academy_cases c WHERE c.booking_id=b.id AND c.status IN('open','approved'))
  RETURNING b.learner_id,f.due_at,f.gross-f.paid AS balance
 )
 INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href)
 SELECT learner_id,'booking_reminder','Academy balance due',
 'Pay £'||(balance/100.0)::numeric(10,2)||' through GLOHAUS by '||to_char(due_at AT TIME ZONE 'Europe/London','DD Mon YYYY HH24:MI')||' UK time.','/academy/bookings' FROM due;
 GET DIAGNOSTICS sent=ROW_COUNT;
 RETURN sent;
END $$;

-- Owner approval is durable before calling Stripe. Retries never change the
-- transfer destination or amount. Uncertain operations require reconciliation
-- before Stripe's idempotency cache can expire.
CREATE FUNCTION beauty.academy_settlement(target uuid,action text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b beauty.academy_bookings; f beauty.academy_finance; dest text; expected text;
BEGIN
 PERFORM beauty.require_owner();
 SELECT * INTO STRICT b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 expected:=CASE action WHEN 'refund' THEN 'refunding' WHEN 'payout' THEN 'transferring' END;
 IF expected IS NULL OR f.paid=0 OR f.settlement NOT IN ('held',expected) OR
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
  OR NOT EXISTS(SELECT FROM beauty.academy_courses WHERE id=b.course_id AND ends_at<=now())
  THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 END IF;
 UPDATE beauty.academy_finance SET approved_by=coalesce(approved_by,beauty.auth_id()),approved_at=coalesce(approved_at,now()),
 destination=dest,settlement=expected WHERE booking_id=target;
 RETURN jsonb_build_object('amount',f.gross-f.fee,'destination',dest,'receipts',
 (SELECT jsonb_agg(jsonb_build_object('intent',intent,'amount',amount) ORDER BY intent)
 FROM beauty.academy_receipts WHERE booking_id=target AND accepted AND NOT refunded));
END $$;

CREATE FUNCTION beauty.academy_refund_result(intent_ref text,refund_ref text,refund_amount integer,result text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid; f beauty.academy_finance; r beauty.academy_receipts;
BEGIN
 SELECT booking_id INTO target FROM beauty.academy_receipts WHERE intent=intent_ref;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 SELECT * INTO STRICT r FROM beauty.academy_receipts WHERE intent=intent_ref FOR UPDATE;
 IF r.refunded AND r.refund_id=refund_ref THEN RETURN; END IF;
 IF r.amount<>refund_amount OR (r.refund_id IS NOT NULL AND r.refund_id<>refund_ref) OR result NOT IN ('pending','succeeded')
 OR (r.accepted AND f.settlement<>'refunding') THEN
  UPDATE beauty.academy_finance SET settlement='review' WHERE booking_id=target;
  RETURN;
 END IF;
 UPDATE beauty.academy_receipts SET refund_id=refund_ref,refunded=result='succeeded' WHERE intent=intent_ref;
 IF r.accepted AND NOT EXISTS(SELECT FROM beauty.academy_receipts WHERE booking_id=target AND accepted AND NOT refunded) THEN
  UPDATE beauty.academy_finance SET settlement='refunded' WHERE booking_id=target;
  UPDATE beauty.academy_bookings SET status='cancelled' WHERE id=target AND status='confirmed';
 END IF;
END $$;

CREATE FUNCTION beauty.academy_review_payment(intent_ref text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 UPDATE beauty.academy_finance SET settlement='review' WHERE booking_id IN
 (SELECT booking_id FROM beauty.academy_receipts WHERE intent=intent_ref)
$$;

CREATE FUNCTION beauty.academy_transfer_result(target uuid,transfer_ref text,account_ref text,net integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE beauty.academy_finance SET transfer_id=transfer_ref,
 settlement=CASE WHEN settlement='review' THEN 'review' ELSE 'transferred' END
 WHERE booking_id=target AND settlement IN('transferring','transferred','review') AND destination=account_ref
 AND gross-fee=net AND (transfer_id IS NULL OR transfer_id=transfer_ref);
 IF NOT FOUND THEN RAISE EXCEPTION 'TRANSFER_MISMATCH'; END IF;
END $$;

REVOKE ALL ON FUNCTION beauty.academy_snapshot(),beauty.academy_check_paid(),beauty.academy_payment_summary(uuid),
 beauty.academy_quote(uuid),beauty.academy_record_payment(uuid,text,integer,text,text),beauty.academy_reminders(),
 beauty.academy_settlement(uuid,text),beauty.academy_refund_result(text,text,integer,text),beauty.academy_review_payment(text),
 beauty.academy_transfer_result(uuid,text,text,integer) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_payment_summary(uuid) TO beauty_admin_ops;
GRANT EXECUTE ON FUNCTION beauty.academy_quote(uuid),beauty.academy_settlement(uuid,text) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_record_payment(uuid,text,integer,text,text),beauty.academy_reminders(),
 beauty.academy_refund_result(text,text,integer,text),beauty.academy_review_payment(text),
 beauty.academy_transfer_result(uuid,text,text,integer) TO beauty_payment_worker;
