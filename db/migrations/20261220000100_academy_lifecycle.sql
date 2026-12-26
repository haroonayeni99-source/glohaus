-- Academy training is independent of professional service prices and cohort rewards.
CREATE TABLE beauty.academy_trainers(
 user_id uuid PRIMARY KEY REFERENCES beauty.users(id),
 kind text NOT NULL CHECK(kind IN ('trainer','partner')),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 120),
 evidence text NOT NULL CHECK(length(trim(evidence)) BETWEEN 5 AND 500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected','suspended')),
 verified_until timestamptz,
 agreement text NOT NULL CHECK(agreement='academy-draft-1'),
 accepted_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status<>'verified' OR verified_until IS NOT NULL)
);
CREATE TABLE beauty.academy_courses(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 trainer_id uuid NOT NULL REFERENCES beauty.academy_trainers(user_id),
 title text NOT NULL CHECK(length(trim(title)) BETWEEN 3 AND 120),
 description text NOT NULL CHECK(length(trim(description)) BETWEEN 10 AND 2000),
 category text NOT NULL CHECK(category IN ('Braiding','Hairstyling','Barbering foundations','Nail artistry','Makeup artistry','Beauty business','Content creation')),
 qualification text NOT NULL CHECK(qualification IN ('attendance','accredited')),
 accreditation text CHECK(length(accreditation)<=300),
 CHECK((qualification='accredited' AND length(trim(coalesce(accreditation,'')))>=5) OR (qualification='attendance' AND nullif(accreditation,'') IS NULL)),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 venue text NOT NULL CHECK(length(trim(venue)) BETWEEN 3 AND 250),
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 500),
 price_pence integer NOT NULL CHECK(price_pence BETWEEN 1 AND 99999999),
 deposit_pence integer CHECK(deposit_pence>0 AND deposit_pence<price_pence),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','published','cancelled')),
 share_code uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 revision integer NOT NULL DEFAULT 1,
 UNIQUE(id,trainer_id)
);
CREATE INDEX academy_course_schedule ON beauty.academy_courses(trainer_id,starts_at);
CREATE TABLE beauty.academy_bookings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 course_id uuid NOT NULL,
 trainer_id uuid NOT NULL,
 FOREIGN KEY(course_id,trainer_id) REFERENCES beauty.academy_courses(id,trainer_id),
 learner_id uuid NOT NULL REFERENCES beauty.users(id) CHECK(learner_id<>trainer_id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled','completed')),
 payment_option text NOT NULL CHECK(payment_option IN ('full','klarna','deposit')),
 source text NOT NULL CHECK(source IN ('platform','trainer')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz DEFAULT now()+interval '35 minutes',
 CHECK(status<>'pending' OR expires_at IS NOT NULL),
 attendance text CHECK(attendance IN('attended','absent')),
 CHECK((status='completed')=(attendance IS NOT NULL)),
 agreement text NOT NULL CHECK(agreement='academy-draft-1')
);
CREATE INDEX academy_course_capacity ON beauty.academy_bookings(course_id,status);
CREATE INDEX academy_learner_schedule ON beauty.academy_bookings(learner_id,status);
CREATE TABLE beauty.academy_cases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 booking_id uuid NOT NULL REFERENCES beauty.academy_bookings(id),
 kind text NOT NULL CHECK(kind IN('refund','dispute')),
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 5 AND 500),
 status text NOT NULL DEFAULT 'open' CHECK(status IN('open','approved','rejected','resolved')),
 created_at timestamptz NOT NULL DEFAULT now(),
 resolution text,
 UNIQUE(booking_id,kind)
);
CREATE TABLE beauty.academy_reviews(
 booking_id uuid PRIMARY KEY REFERENCES beauty.academy_bookings(id),
 rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
 body text NOT NULL CHECK(length(trim(body)) BETWEEN 3 AND 500)
);
CREATE TABLE beauty.academy_audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor uuid NOT NULL REFERENCES beauty.users(id),
 action text NOT NULL, target uuid NOT NULL, reason text,
 created_at timestamptz NOT NULL DEFAULT now()
);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['academy_trainers','academy_courses','academy_bookings','academy_cases','academy_reviews','academy_audit'] LOOP
  EXECUTE format('ALTER TABLE beauty.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE beauty.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON beauty.%I FROM PUBLIC,anon,authenticated,beauty_app,beauty_admin_ops',t);
  EXECUTE format('GRANT SELECT,INSERT ON beauty.%I TO beauty_admin_ops',t);
  IF t NOT IN ('academy_audit','academy_reviews') THEN
   EXECUTE format('GRANT UPDATE ON beauty.%I TO beauty_admin_ops',t);
  END IF;
  EXECUTE format('CREATE POLICY academy_ops ON beauty.%I TO beauty_admin_ops USING(true) WITH CHECK(true)',t);
 END LOOP;
END $$;

CREATE FUNCTION beauty.academy_actor() RETURNS uuid LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 SELECT id INTO actor FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active'
 AND deleted_at IS NULL AND (restricted_until IS NULL OR restricted_until<=now());
 IF actor IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $$;

CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 actor uuid:=beauty.academy_actor(); op text:=p->>'action'; target uuid:=(p->>'id')::uuid;
 why text:=trim(p->>'reason'); c beauty.academy_courses; b beauty.academy_bookings; t beauty.academy_trainers;
BEGIN
 IF op IN ('verify','publish','resolve') THEN PERFORM beauty.require_owner(); END IF;
 IF op IN ('verify','publish','resolve','cancel','cancelCourse','case') AND length(coalesce(why,'')) NOT BETWEEN 5 AND 500 THEN
  RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';
 END IF;
 IF op='apply' THEN
  IF p->>'kind'='partner' AND partners IS NOT TRUE THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,agreement)
  VALUES(actor,p->>'kind',p->>'name',p->>'evidence',p->>'agreement')
  ON CONFLICT(user_id) DO UPDATE SET kind=excluded.kind,name=excluded.name,evidence=excluded.evidence,
    status='pending',verified_until=NULL,accepted_at=now(),agreement=excluded.agreement
    WHERE academy_trainers.status='rejected'
  RETURNING user_id INTO target;
 ELSIF op='verify' THEN
  UPDATE beauty.academy_trainers SET status=p->>'status',verified_until=CASE WHEN p->>'status'='verified' THEN (p->>'verified_until')::timestamptz END
  WHERE user_id=target AND user_id<>actor AND (kind='trainer' OR partners IS TRUE OR p->>'status'='suspended')
  AND (p->>'status' IN ('rejected','suspended') OR (p->>'status'='verified' AND p->'checks'='true'::jsonb AND (p->>'verified_until')::timestamptz>now()))
  RETURNING user_id INTO target;
 ELSIF op='save' THEN
  SELECT * INTO t FROM beauty.academy_trainers WHERE user_id=actor AND status='verified'
  AND verified_until>(p->>'ends_at')::timestamptz AND (kind='trainer' OR partners IS TRUE) FOR UPDATE;
  IF NOT FOUND OR (p->>'starts_at')::timestamptz<=now() THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
  IF target IS NOT NULL THEN
   PERFORM 1 FROM beauty.academy_courses WHERE id=target AND trainer_id=actor AND status='draft' FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  END IF;
  INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,accreditation,starts_at,ends_at,venue,capacity,price_pence,deposit_pence)
  VALUES(coalesce(target,gen_random_uuid()),actor,p->>'title',p->>'description',p->>'category',p->>'qualification',p->>'accreditation',
   (p->>'starts_at')::timestamptz,(p->>'ends_at')::timestamptz,p->>'venue',(p->>'capacity')::int,(p->>'price_pence')::int,(p->>'deposit_pence')::int)
  ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,category=excluded.category,
   qualification=excluded.qualification,accreditation=excluded.accreditation,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
   venue=excluded.venue,capacity=excluded.capacity,price_pence=excluded.price_pence,deposit_pence=excluded.deposit_pence,revision=academy_courses.revision+1
   WHERE academy_courses.trainer_id=actor AND academy_courses.status='draft'
  RETURNING id INTO target;
 ELSIF op IN ('publish','book') THEN
  SELECT tr.* INTO t FROM beauty.academy_trainers tr JOIN beauty.academy_courses ac ON ac.trainer_id=tr.user_id
  JOIN beauty.users u ON u.id=tr.user_id WHERE ac.id=target AND tr.status='verified' AND tr.verified_until>ac.ends_at
  AND (tr.kind='trainer' OR partners IS TRUE) AND u.status='active' AND u.deleted_at IS NULL
  AND (u.restricted_until IS NULL OR u.restricted_until<=now()) FOR UPDATE OF tr;
  IF NOT FOUND THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM beauty.academy_courses WHERE id=target AND trainer_id<>actor AND starts_at>now()+interval '35 minutes' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
  IF op='publish' THEN
   UPDATE beauty.academy_courses SET status='published' WHERE id=c.id AND status='draft' AND revision=(p->>'revision')::int
    AND p->'checks'='true'::jsonb AND t.verified_until>c.ends_at
    AND NOT EXISTS(SELECT 1 FROM beauty.academy_courses ac WHERE ac.trainer_id=c.trainer_id AND ac.status='published'
     AND ac.starts_at<c.ends_at AND ac.ends_at>c.starts_at) RETURNING id INTO target;
  ELSE
   PERFORM pg_advisory_xact_lock(hashtextextended('academy-learner:'||actor,0));
   IF c.status<>'published' OR (p->>'payment_option'='klarna' AND klarna IS NOT TRUE)
    OR (p->>'payment_option'='deposit' AND (c.deposit_pence IS NULL OR c.starts_at<=now()+interval '24 hours 35 minutes'))
    OR (SELECT count(*) FROM beauty.academy_bookings ab WHERE ab.course_id=c.id AND
        (ab.status='confirmed' OR (ab.status='pending' AND ab.expires_at>now())))>=c.capacity
    OR EXISTS(SELECT 1 FROM beauty.academy_bookings ab JOIN beauty.academy_courses ac ON ac.id=ab.course_id
     WHERE ab.learner_id=actor AND (ab.status='confirmed' OR (ab.status='pending' AND ab.expires_at>now()))
     AND ac.starts_at<c.ends_at AND ac.ends_at>c.starts_at)
   THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
   INSERT INTO beauty.academy_bookings(course_id,trainer_id,learner_id,payment_option,source,agreement)
   VALUES(c.id,c.trainer_id,actor,p->>'payment_option',CASE WHEN c.share_code=(p->>'share_code')::uuid THEN 'trainer' ELSE 'platform' END,p->>'agreement')
   RETURNING id INTO target;
  END IF;
 ELSIF op='cancelCourse' THEN
  UPDATE beauty.academy_courses SET status='cancelled' WHERE id=target AND trainer_id=actor AND status<>'cancelled' AND starts_at>now() RETURNING id INTO target;
  IF target IS NOT NULL THEN
   WITH affected AS (
    UPDATE beauty.academy_bookings SET status='cancelled' WHERE course_id=target AND status='confirmed' RETURNING id
   ) INSERT INTO beauty.academy_cases(booking_id,kind,reason) SELECT id,'refund','Course cancelled by trainer' FROM affected
   ON CONFLICT(booking_id,kind) DO UPDATE SET status='open',resolution=NULL WHERE academy_cases.status='rejected';
   UPDATE beauty.academy_bookings SET status='cancelled' WHERE course_id=target AND status='pending';
  END IF;
 ELSIF op IN ('cancel','attendance','review','case') THEN
  SELECT * INTO b FROM beauty.academy_bookings WHERE id=target AND actor IN (trainer_id,learner_id) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM beauty.academy_courses WHERE id=b.course_id;
  IF op='cancel' AND actor=b.learner_id AND b.status IN ('pending','confirmed') AND c.starts_at>now() THEN
   UPDATE beauty.academy_bookings SET status='cancelled' WHERE id=b.id;
   IF b.status='confirmed' THEN
    INSERT INTO beauty.academy_cases(booking_id,kind,reason) VALUES(b.id,'refund',why)
    ON CONFLICT(booking_id,kind) DO UPDATE SET status='open',resolution=NULL WHERE academy_cases.status='rejected';
   END IF;
  ELSIF op='attendance' AND actor=b.trainer_id AND b.status='confirmed' AND c.ends_at<=now() THEN
   UPDATE beauty.academy_bookings SET status='completed',attendance=p->>'attendance' WHERE id=b.id;
  ELSIF op='review' AND actor=b.learner_id AND b.attendance='attended' THEN
   INSERT INTO beauty.academy_reviews(booking_id,rating,body) VALUES(b.id,(p->>'rating')::int,p->>'body');
  ELSIF op='case' AND actor=b.learner_id AND b.status IN ('confirmed','completed','cancelled') THEN
   INSERT INTO beauty.academy_cases(booking_id,kind,reason) VALUES(b.id,p->>'kind',why) RETURNING id INTO target;
  ELSE RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 ELSIF op='resolve' THEN
  UPDATE beauty.academy_cases x SET status=p->>'status',resolution=why FROM beauty.academy_bookings ab
   WHERE x.id=target AND x.booking_id=ab.id AND actor NOT IN(ab.trainer_id,ab.learner_id) AND x.status='open'
   AND ((x.kind='refund' AND p->>'status' IN ('approved','rejected')) OR (x.kind='dispute' AND p->>'status'='resolved'))
   RETURNING x.id INTO target;
 ELSE RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023'; END IF;
 IF target IS NULL THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023'; END IF;
 INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,op,target,why);
 RETURN target;
END $$;

CREATE FUNCTION beauty.academy_overview(is_owner boolean,existing boolean,partners boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor();
BEGIN
 IF is_owner THEN PERFORM beauty.require_owner(); END IF;
 RETURN (
 WITH related AS MATERIALIZED (
  SELECT b.* FROM beauty.academy_bookings b WHERE is_owner OR actor IN (b.trainer_id,b.learner_id)
 ), visible AS MATERIALIZED (
  SELECT c.*,t.name AS trainer_name FROM beauty.academy_courses c
  JOIN beauty.academy_trainers t ON c.trainer_id=t.user_id JOIN beauty.users u ON u.id=t.user_id
  WHERE is_owner OR EXISTS(SELECT FROM related WHERE course_id=c.id)
  OR (NOT existing AND (c.trainer_id=actor OR (c.status='published' AND c.starts_at>now()+interval '35 minutes'
   AND t.status='verified' AND t.verified_until>c.ends_at AND (t.kind='trainer' OR partners IS TRUE)
   AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now()))))
 )
 SELECT jsonb_build_object('userId',actor,
 'trainers',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM beauty.academy_trainers t WHERE is_owner OR (NOT existing AND t.user_id=actor)),'[]'),
 'courses',coalesce((SELECT jsonb_agg((to_jsonb(c)-'share_code')||jsonb_build_object(
   'share_code',CASE WHEN c.trainer_id=actor THEN c.share_code END,
   'available',CASE WHEN c.status='published' AND c.starts_at>now()+interval '35 minutes'
    THEN greatest(0,c.capacity-(SELECT count(*) FROM beauty.academy_bookings b WHERE b.course_id=c.id
    AND (b.status='confirmed' OR (b.status='pending' AND b.expires_at>now())))) ELSE 0 END) ORDER BY c.starts_at) FROM visible c),'[]'),
 'bookings',coalesce((SELECT jsonb_agg(to_jsonb(b)||jsonb_build_object('payment',beauty.academy_payment_summary(b.id)) ORDER BY b.created_at DESC) FROM related b),'[]'),
 'reviews',coalesce((SELECT jsonb_agg(jsonb_build_object('course_id',b.course_id,'rating',r.rating,'body',r.body,
   'booking_id',CASE WHEN is_owner OR actor IN (b.trainer_id,b.learner_id) THEN b.id END))
  FROM beauty.academy_reviews r JOIN beauty.academy_bookings b ON b.id=r.booking_id
  JOIN visible c ON b.course_id=c.id WHERE NOT existing OR actor IN (b.trainer_id,b.learner_id)),'[]'),
 'cases',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC)
  FROM beauty.academy_cases x JOIN related b ON b.id=x.booking_id WHERE is_owner OR actor=b.learner_id),'[]'))
 );
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.academy_actor() OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.academy_overview(boolean,boolean,boolean) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.academy_actor(),beauty.academy_manage(jsonb,boolean,boolean),beauty.academy_overview(boolean,boolean,boolean)
 FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean),beauty.academy_overview(boolean,boolean,boolean) TO beauty_app;
