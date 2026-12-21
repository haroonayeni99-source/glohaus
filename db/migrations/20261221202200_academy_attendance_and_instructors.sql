-- Additive, isolated-first Academy operations; no checkout or release activation.
ALTER TABLE beauty.academy_cases DROP CONSTRAINT academy_cases_kind_check;
ALTER TABLE beauty.academy_cases ADD CONSTRAINT academy_cases_kind_check CHECK(kind IN ('refund','dispute','completion'));
ALTER TABLE beauty.academy_bookings
 ADD COLUMN check_in_code uuid NOT NULL DEFAULT gen_random_uuid(),
 ADD COLUMN completion_recorded_at timestamptz,
 ADD COLUMN checked_in_at timestamptz,
 ADD COLUMN learner_confirmed_at timestamptz,
 ADD COLUMN completion_evidence text CHECK(length(completion_evidence) BETWEEN 5 AND 500);
ALTER TABLE beauty.academy_courses
 ADD COLUMN level text NOT NULL DEFAULT 'Beginner' CHECK(level IN ('Beginner','Intermediate','Advanced','All levels')),
 ADD COLUMN format text NOT NULL DEFAULT 'in_person' CHECK(format IN ('in_person','online')),
 ADD COLUMN learning_outcomes text NOT NULL DEFAULT '' CHECK(length(learning_outcomes)<=2000),
 ADD COLUMN requirements text NOT NULL DEFAULT '' CHECK(length(requirements)<=1000),
 ADD COLUMN cancellation_terms text NOT NULL DEFAULT '' CHECK(length(cancellation_terms)<=1500);
CREATE TABLE beauty.academy_instructors(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organisation_id uuid NOT NULL REFERENCES beauty.academy_trainers(user_id),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 120),
 evidence text NOT NULL CHECK(length(trim(evidence)) BETWEEN 5 AND 500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','suspended','rejected')),
 verified_until timestamptz,
 UNIQUE(id,organisation_id),
 CHECK(status<>'verified' OR verified_until IS NOT NULL)
);
ALTER TABLE beauty.academy_courses ADD COLUMN instructor_id uuid;
ALTER TABLE beauty.academy_courses ADD CONSTRAINT academy_instructor_organisation
 FOREIGN KEY(instructor_id,trainer_id) REFERENCES beauty.academy_instructors(id,organisation_id);
ALTER TABLE beauty.academy_instructors ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_instructors FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_instructors FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;

ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); target uuid:=(p->>'id')::uuid;
 op text:=p->>'action'; b beauty.academy_bookings; c beauty.academy_courses; result uuid;
BEGIN
 IF op='resolve' AND EXISTS(SELECT FROM beauty.academy_cases WHERE id=target AND kind='completion') THEN
  PERFORM beauty.require_owner();
  SELECT ab.* INTO b FROM beauty.academy_bookings ab JOIN beauty.academy_cases ac ON ac.booking_id=ab.id WHERE ac.id=target FOR UPDATE OF ab;
  IF actor IN (b.learner_id,b.trainer_id) OR p->>'status'<>'resolved' OR length(trim(coalesce(p->>'reason','')))<5
   OR b.status<>'completed' OR b.attendance IS DISTINCT FROM 'attended' OR (b.checked_in_at IS NULL AND b.completion_evidence IS NULL)
  THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
  UPDATE beauty.academy_cases SET status='resolved',resolution=p->>'reason' WHERE id=target AND status='open';
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
  INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,op,target,p->>'reason');
  RETURN target;
 ELSIF op IN ('checkIn','confirmAttendance','attendance') THEN
  SELECT * INTO b FROM beauty.academy_bookings WHERE id=target AND actor IN (trainer_id,learner_id) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  SELECT * INTO STRICT c FROM beauty.academy_courses WHERE id=b.course_id;
  IF op='checkIn' THEN
   IF actor<>b.trainer_id OR b.status<>'confirmed' OR b.check_in_code IS DISTINCT FROM (p->>'code')::uuid
    OR now()<c.starts_at-interval '2 hours' OR now()>c.ends_at
   THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
   UPDATE beauty.academy_bookings SET checked_in_at=coalesce(checked_in_at,now()) WHERE id=target;
  ELSIF op='confirmAttendance' THEN
   IF actor<>b.learner_id OR b.status NOT IN ('confirmed','completed') OR c.ends_at>now()
   THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
   UPDATE beauty.academy_bookings SET learner_confirmed_at=coalesce(learner_confirmed_at,now()) WHERE id=target;
  ELSE
   IF actor<>b.trainer_id OR c.ends_at>now() OR b.status NOT IN ('confirmed','completed')
   THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
   IF b.status='confirmed' THEN PERFORM beauty.academy_manage_base(p,partners,klarna); END IF;
   UPDATE beauty.academy_bookings SET completion_evidence=nullif(trim(p->>'evidence'),'') WHERE id=target;
  END IF;
  INSERT INTO beauty.academy_audit(actor,action,target) VALUES(actor,op,target);
  RETURN target;
 ELSIF op IN ('saveInstructor','verifyInstructor') THEN
  IF op='verifyInstructor' THEN
   PERFORM beauty.require_owner();
   IF length(trim(coalesce(p->>'reason','')))<5 OR p->>'status' NOT IN ('verified','rejected','suspended')
    OR (p->>'status'='verified' AND (p->'checks' IS DISTINCT FROM 'true'::jsonb OR (p->>'verified_until')::timestamptz<=now()))
   THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
   UPDATE beauty.academy_instructors SET status=p->>'status',verified_until=CASE WHEN p->>'status'='verified' THEN (p->>'verified_until')::timestamptz END
   WHERE id=target AND organisation_id<>actor RETURNING id INTO result;
  ELSE
   IF partners IS NOT TRUE OR NOT EXISTS(SELECT FROM beauty.academy_trainers WHERE user_id=actor AND kind='partner' AND status='verified' AND verified_until>now())
   THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
   INSERT INTO beauty.academy_instructors(id,organisation_id,name,evidence)
   VALUES(coalesce(target,gen_random_uuid()),actor,p->>'name',p->>'evidence')
   ON CONFLICT(id) DO UPDATE SET name=excluded.name,evidence=excluded.evidence,status='pending',verified_until=NULL
   WHERE academy_instructors.organisation_id=actor RETURNING id INTO result;
  END IF;
  IF result IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,op,result,p->>'reason');
  RETURN result;
 END IF;
 IF op IN ('publish','book') THEN
  PERFORM 1 FROM beauty.academy_trainers t JOIN beauty.academy_courses ac ON ac.trainer_id=t.user_id WHERE ac.id=target FOR UPDATE OF t;
  SELECT * INTO c FROM beauty.academy_courses WHERE id=target;
  PERFORM 1 FROM beauty.academy_instructors WHERE id=c.instructor_id FOR SHARE;
  IF EXISTS(SELECT FROM beauty.academy_trainers WHERE user_id=c.trainer_id AND kind='partner')
   AND NOT EXISTS(SELECT FROM beauty.academy_instructors WHERE id=c.instructor_id AND organisation_id=c.trainer_id AND status='verified' AND verified_until>c.ends_at)
  THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
 END IF;
 result:=beauty.academy_manage_base(p,partners,klarna);
 IF op='save' THEN
  UPDATE beauty.academy_courses SET level=coalesce(p->>'level','Beginner'),format=coalesce(p->>'format','in_person'),
   learning_outcomes=coalesce(p->>'learning_outcomes',''),requirements=coalesce(p->>'requirements',''),
   cancellation_terms=coalesce(p->>'cancellation_terms',''),instructor_id=(p->>'instructor_id')::uuid
  WHERE id=result;
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;

ALTER FUNCTION beauty.academy_overview(boolean,boolean,boolean) RENAME TO academy_overview_base;
REVOKE ALL ON FUNCTION beauty.academy_overview_base(boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.academy_overview(is_owner boolean,existing boolean,partners boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); payload jsonb;
BEGIN
 payload:=beauty.academy_overview_base(is_owner,existing,partners);
 -- Check-in secrets are visible only to the booked learner, never in course discovery.
 payload:=jsonb_set(payload,'{bookings}',coalesce((SELECT jsonb_agg(
  (item-'check_in_code')||jsonb_build_object('check_in_code',CASE WHEN item->>'learner_id'=actor::text AND item->>'status'='confirmed' THEN item->>'check_in_code' END)
 ) FROM jsonb_array_elements(payload->'bookings') item),'[]'::jsonb));
 RETURN payload||jsonb_build_object('instructors',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM beauty.academy_instructors i
 WHERE is_owner OR i.organisation_id=actor),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION beauty.academy_overview(boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_overview(boolean,boolean,boolean) TO beauty_app;

-- Record attendance even while a complaint is open; completion cannot clear the hold.
CREATE OR REPLACE FUNCTION beauty.academy_check_paid() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.status IN ('confirmed','completed') AND NOT EXISTS(
  SELECT FROM beauty.academy_finance WHERE booking_id=NEW.id
  AND (NEW.status='completed' OR settlement='held')
  AND paid>=CASE WHEN NEW.status='confirmed' THEN first_amount ELSE gross END
 ) THEN RAISE EXCEPTION 'PAYMENT_REQUIRED'; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION beauty.academy_completion_review() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE total integer;
BEGIN
 -- Non-response by a learner does not itself cause review. Trainer completion
 -- plus check-in or recorded evidence can qualify without a learner response.
 WITH missing AS (
  SELECT b.id FROM beauty.academy_bookings b JOIN beauty.academy_courses c ON c.id=b.course_id
  JOIN beauty.academy_finance f ON f.booking_id=b.id
  WHERE b.status IN ('confirmed','completed') AND c.ends_at<=now()-interval '24 hours'
  AND f.settlement='held' AND (b.status<>'completed' OR b.attendance IS DISTINCT FROM 'attended'
    OR (b.checked_in_at IS NULL AND b.completion_evidence IS NULL))
  ORDER BY b.id FOR UPDATE OF b,f SKIP LOCKED
 ) INSERT INTO beauty.academy_cases(booking_id,kind,reason)
 SELECT id,'completion','Completion evidence missing. Verify fulfilment and the applicable no-show policy before release.' FROM missing
 ON CONFLICT(booking_id,kind) DO NOTHING;
 GET DIAGNOSTICS total=ROW_COUNT;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_completion_review() FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_completion_review() TO beauty_payment_worker;

CREATE FUNCTION beauty.academy_completion_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.settlement='transferring' AND NOT EXISTS(SELECT FROM beauty.academy_bookings b WHERE b.id=NEW.booking_id
  AND b.attendance='attended' AND (b.checked_in_at IS NOT NULL OR b.completion_evidence IS NOT NULL))
 THEN RAISE EXCEPTION 'COMPLETION_EVIDENCE_REQUIRED' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER academy_completion_guard BEFORE UPDATE OF settlement ON beauty.academy_finance
 FOR EACH ROW EXECUTE FUNCTION beauty.academy_completion_guard();
REVOKE ALL ON FUNCTION beauty.academy_completion_guard() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;

CREATE OR REPLACE FUNCTION beauty.academy_release_plan(target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE b beauty.academy_bookings; f beauty.academy_finance;
BEGIN
 SELECT * INTO STRICT b FROM beauty.academy_bookings WHERE id=target FOR UPDATE;
 SELECT * INTO STRICT f FROM beauty.academy_finance WHERE booking_id=target FOR UPDATE;
 IF f.settlement<>'transferring' OR f.approved_at IS NULL OR f.approved_at<=now()-interval '23 hours'
 OR f.destination IS NULL OR f.transfer_id IS NOT NULL OR f.paid<>f.gross OR b.status<>'completed'
 OR b.attendance IS DISTINCT FROM 'attended' OR (b.checked_in_at IS NULL AND b.completion_evidence IS NULL)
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

CREATE FUNCTION beauty.academy_completion_time() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.status='completed' AND (OLD.status IS DISTINCT FROM 'completed' OR NEW.completion_evidence IS DISTINCT FROM OLD.completion_evidence) THEN NEW.completion_recorded_at:=now(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER academy_completion_time BEFORE UPDATE OF status,completion_evidence ON beauty.academy_bookings FOR EACH ROW EXECUTE FUNCTION beauty.academy_completion_time();
REVOKE ALL ON FUNCTION beauty.academy_completion_time() FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
