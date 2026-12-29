-- One course price/capacity applies to the full ordered programme. Existing
-- courses retain their single interval. Earnings stay held through the final end.
ALTER TABLE beauty.academy_courses ADD COLUMN sessions jsonb;
ALTER TABLE beauty.academy_courses ADD CONSTRAINT academy_sessions_array CHECK(sessions IS NULL OR
 (jsonb_typeof(sessions)='array' AND jsonb_array_length(sessions) BETWEEN 1 AND 30));
-- Preserve all existing financial and notice guards for published date changes,
-- including when only an intermediate session changes.
DO $$ DECLARE old text; updated text; BEGIN
 SELECT pg_get_functiondef('beauty.academy_manage(jsonb,boolean,boolean)'::regprocedure) INTO old;
 updated:=replace(old,'OR (new_start=c.starts_at AND new_end=c.ends_at)',
  'OR (new_start=c.starts_at AND new_end=c.ends_at AND (p->''sessions'') IS NOT DISTINCT FROM c.sessions)');
 IF old=updated THEN RAISE EXCEPTION 'ACADEMY_SESSION_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
END $$;
ALTER FUNCTION beauty.academy_manage(jsonb,boolean,boolean) RENAME TO academy_manage_sessions_base;
REVOKE ALL ON FUNCTION beauty.academy_manage_sessions_base(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_manage(p jsonb,partners boolean,klarna boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); target uuid; item jsonb; programme jsonb;
 first_start timestamptz; final_end timestamptz; next_start timestamptz; next_end timestamptz; old_programme jsonb;
BEGIN
 IF p->>'action' NOT IN ('save','reschedule') THEN RETURN beauty.academy_manage_sessions_base(p,partners,klarna); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('academy-schedule',0));
 IF p->>'id' IS NOT NULL THEN
  SELECT sessions INTO old_programme FROM beauty.academy_courses WHERE id=(p->>'id')::uuid AND trainer_id=actor FOR UPDATE;
 END IF;
 programme:=p->'sessions';
 -- Old clients cannot silently collapse a multi-session programme.
 IF programme IS NULL AND coalesce(jsonb_array_length(old_programme),0)>1
 THEN RAISE EXCEPTION 'SESSION_DATES_REQUIRED' USING ERRCODE='22023'; END IF;
 IF programme IS NOT NULL THEN
  IF jsonb_typeof(programme)<>'array' OR jsonb_array_length(programme) NOT BETWEEN 1 AND 30
  THEN RAISE EXCEPTION 'INVALID_SESSIONS' USING ERRCODE='22023'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(programme) LOOP
   next_start:=(item->>'starts_at')::timestamptz; next_end:=(item->>'ends_at')::timestamptz;
   IF next_start IS NULL OR next_end IS NULL OR NOT isfinite(next_start) OR NOT isfinite(next_end)
    OR next_start<=now() OR next_end<=next_start OR (final_end IS NOT NULL AND next_start<final_end)
    OR (item-'starts_at'-'ends_at')<>'{}'::jsonb
   THEN RAISE EXCEPTION 'INVALID_SESSIONS' USING ERRCODE='22023'; END IF;
   first_start:=coalesce(first_start,next_start); final_end:=next_end;
  END LOOP;
  IF first_start IS DISTINCT FROM (p->>'starts_at')::timestamptz OR final_end IS DISTINCT FROM (p->>'ends_at')::timestamptz
  THEN RAISE EXCEPTION 'SESSION_BOUNDS_MISMATCH' USING ERRCODE='22023'; END IF;
 END IF;
 target:=beauty.academy_manage_sessions_base(p,partners,klarna);
 UPDATE beauty.academy_courses SET sessions=programme WHERE id=target AND trainer_id=actor;
 IF programme IS DISTINCT FROM old_programme THEN
  INSERT INTO beauty.academy_audit(actor,action,target,reason) VALUES(actor,'courseSessions',target,
   jsonb_build_object('previousSessions',old_programme,'sessions',programme,'reason',p->>'reason')::text);
 END IF;
 RETURN target;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_manage(jsonb,boolean,boolean) TO beauty_app;

-- Timetable checks compare teaching sessions, allowing bookings in programme
-- gaps. The first/final bounds remain the payment and completion anchors.
CREATE FUNCTION beauty.academy_schedules_overlap(existing_course uuid,proposed jsonb,first_start timestamptz,final_end timestamptz) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM beauty.academy_courses c,
  jsonb_array_elements(coalesce(c.sessions,jsonb_build_array(jsonb_build_object('starts_at',c.starts_at,'ends_at',c.ends_at)))) a,
  jsonb_array_elements(coalesce(proposed,jsonb_build_array(jsonb_build_object('starts_at',first_start,'ends_at',final_end)))) b
  WHERE c.id=existing_course AND (a->>'starts_at')::timestamptz<(b->>'ends_at')::timestamptz
   AND (a->>'ends_at')::timestamptz>(b->>'starts_at')::timestamptz)
$$;
REVOKE ALL ON FUNCTION beauty.academy_schedules_overlap(uuid,jsonb,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_schedules_overlap(uuid,jsonb,timestamptz,timestamptz) TO beauty_admin_ops;
DO $$ DECLARE old text; updated text; BEGIN
 SELECT pg_get_functiondef('beauty.academy_manage_base(jsonb,boolean,boolean)'::regprocedure) INTO old;
 updated:=replace(old,'ac.starts_at<c.ends_at AND ac.ends_at>c.starts_at',
 'beauty.academy_schedules_overlap(ac.id,c.sessions,c.starts_at,c.ends_at)');
 IF old=updated THEN RAISE EXCEPTION 'ACADEMY_SESSION_CONFLICT_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_manage_sessions_base(jsonb,boolean,boolean)'::regprocedure) INTO old;
 updated:=replace(old,'other.starts_at<new_end AND other.ends_at>new_start',
 'beauty.academy_schedules_overlap(other.id,p->''sessions'',new_start,new_end)');
 updated:=replace(updated,'oc.starts_at<new_end AND oc.ends_at>new_start',
 'beauty.academy_schedules_overlap(oc.id,p->''sessions'',new_start,new_end)');
 IF old=updated THEN RAISE EXCEPTION 'ACADEMY_RESCHEDULE_CONFLICT_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
END $$;
