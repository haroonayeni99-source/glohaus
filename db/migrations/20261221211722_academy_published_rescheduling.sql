-- Isolated first. Serialise new booking/publication and schedule changes before
-- taking trainer/course locks; financial workers retain booking -> finance locks.
ALTER TABLE beauty.academy_courses ADD COLUMN rescheduled_at timestamptz,
 ADD COLUMN previous_starts_at timestamptz, ADD COLUMN schedule_change_reason text;
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_schedule_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_schedule_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); target uuid:=(p->>'id')::uuid;
 c beauty.academy_courses; t beauty.academy_trainers; b beauty.academy_bookings;
 new_start timestamptz; new_end timestamptz;
BEGIN
 IF p->>'action' IN ('save','publish','book','reschedule') THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('academy-schedule',0));
 END IF;
 IF p->>'action'<>'reschedule' THEN RETURN beauty.academy_manage_schedule_base(p,partners,klarna); END IF;
 SELECT * INTO t FROM beauty.academy_trainers WHERE user_id=actor FOR UPDATE;
 SELECT * INTO c FROM beauty.academy_courses WHERE id=target AND trainer_id=actor FOR UPDATE;
 IF c.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 new_start:=(p->>'starts_at')::timestamptz; new_end:=(p->>'ends_at')::timestamptz;
 IF c.status<>'published' OR c.starts_at<=now() OR c.revision IS DISTINCT FROM (p->>'revision')::int
  OR new_start IS NULL OR new_end IS NULL OR new_start<=now()+interval '35 minutes' OR new_end<=new_start
  OR (new_start=c.starts_at AND new_end=c.ends_at)
  OR length(trim(coalesce(p->>'reason',''))) NOT BETWEEN 5 AND 500
  OR t.status<>'verified' OR t.verified_until<=new_end
 THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 IF t.kind='partner' THEN
  PERFORM 1 FROM beauty.academy_instructors WHERE id=c.instructor_id AND organisation_id=actor
   AND status='verified' AND verified_until>new_end FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
 END IF;
 -- Never rewrite an already approved/uncertain transfer or a refund in flight.
 FOR b IN SELECT * FROM beauty.academy_bookings WHERE course_id=target ORDER BY id FOR UPDATE LOOP
  PERFORM 1 FROM beauty.academy_finance WHERE booking_id=b.id FOR UPDATE;
  IF b.status='completed' OR b.checked_in_at IS NOT NULL OR EXISTS(SELECT FROM beauty.academy_finance WHERE booking_id=b.id
   AND (approved_at IS NOT NULL OR transfer_id IS NOT NULL OR settlement IN ('transferring','transferred','refunding')))
   OR EXISTS(SELECT FROM beauty.academy_refund_operations WHERE booking_id=b.id AND status IN ('queued','pending'))
   OR (b.status='confirmed' AND b.payment_option='deposit' AND new_start<=now()+interval '24 hours 35 minutes'
       AND EXISTS(SELECT FROM beauty.academy_finance WHERE booking_id=b.id AND paid<gross))
  THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF EXISTS(SELECT FROM beauty.academy_courses other WHERE other.id<>target AND other.trainer_id=actor
  AND other.status='published' AND other.starts_at<new_end AND other.ends_at>new_start)
 OR EXISTS(SELECT FROM beauty.academy_bookings ours JOIN beauty.academy_bookings other
   ON other.learner_id=ours.learner_id AND other.course_id<>target
  JOIN beauty.academy_courses oc ON oc.id=other.course_id
  WHERE ours.course_id=target AND ours.status='confirmed'
   AND (other.status='confirmed' OR (other.status='pending' AND other.expires_at>now()))
   AND oc.starts_at<new_end AND oc.ends_at>new_start)
 THEN RAISE EXCEPTION 'SCHEDULE_CONFLICT' USING ERRCODE='22023'; END IF;
 UPDATE beauty.academy_courses SET previous_starts_at=starts_at,starts_at=new_start,ends_at=new_end,
  rescheduled_at=now(),schedule_change_reason=trim(p->>'reason'),revision=revision+1 WHERE id=target;
 UPDATE beauty.academy_finance f SET due_at=new_start-interval '24 hours',reminder_stage=0
 FROM beauty.academy_bookings ab WHERE ab.id=f.booking_id AND ab.course_id=target
  AND ab.status='confirmed' AND ab.payment_option='deposit';
 -- Old checkout sessions cannot confirm an unpaid reservation for changed dates.
 INSERT INTO beauty.in_app_notifications(user_id,kind,title,body,href)
 SELECT learner_id,'booking_reminder','Academy dates changed',
  'New dates: '||to_char(new_start AT TIME ZONE 'Europe/London','DD Mon YYYY HH24:MI')||' to '||
  to_char(new_end AT TIME ZONE 'Europe/London','DD Mon YYYY HH24:MI')||' UK time. '||trim(p->>'reason')||
  CASE WHEN status='pending' THEN ' Your unpaid reservation was cancelled. Please check the dates before reserving again.'
   ELSE ' Check your updated balance deadline, or request cancellation or a refund in My Learning. Your statutory rights are unaffected.' END,
  '/academy/bookings' FROM beauty.academy_bookings WHERE course_id=target AND status IN ('pending','confirmed');
 UPDATE beauty.academy_bookings SET status='cancelled' WHERE course_id=target AND status='pending';
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'reschedule',target,
  jsonb_build_object('reason',trim(p->>'reason'),'previousStart',c.starts_at,'previousEnd',c.ends_at,
   'startsAt',new_start,'endsAt',new_end,'revision',c.revision)::text);
 RETURN target;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;
