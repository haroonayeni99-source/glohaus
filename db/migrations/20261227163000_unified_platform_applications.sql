-- Same explicit decision workflow for platform professionals, trainers,
-- organisations and non-payment Academy partnerships. No KYC/payment override.
ALTER TABLE beauty.application_accounts ADD COLUMN information_received_at timestamptz;
GRANT UPDATE(information_received_at) ON beauty.application_accounts TO beauty_admin_ops;
DO $$ DECLARE old text;updated text;signature text;before_text text:='''Academy application: independent trainer'',''Academy application: training organisation''';after_text text:='''Academy application: independent trainer'',''Academy application: training organisation'',''Academy application: partnership'',''Professional application: verification''';BEGIN
 FOREACH signature IN ARRAY ARRAY['owner_decide_application_base(uuid,text,text,integer)','owner_application_requests()','link_my_application_receipt_base(uuid,text)'] LOOP
  SELECT pg_get_functiondef(('beauty.'||signature)::regprocedure) INTO old;
  updated:=replace(old,before_text,after_text);
  IF old=updated THEN RAISE EXCEPTION 'UNIFIED_APPLICATION_PATCH_MISMATCH: %',signature;END IF;EXECUTE updated;
 END LOOP;
 -- Trainer decisions are ordered only against other trainer/partner decisions.
 SELECT pg_get_functiondef('beauty.sync_trainer_application(uuid)'::regprocedure) INTO old;
 updated:=replace(old,'WHERE a.user_id=linked.user_id ORDER BY',
 'WHERE a.user_id=linked.user_id AND EXISTS(SELECT FROM beauty.support_requests sr WHERE sr.id=a.application_id AND sr.reference LIKE ''Academy application: %'') ORDER BY');
 updated:=replace(updated,'SELECT * INTO STRICT source FROM beauty.support_requests WHERE id=target;',
 'SELECT * INTO STRICT source FROM beauty.support_requests WHERE id=target; IF source.reference NOT LIKE ''Academy application: %'' THEN RETURN;END IF;');
 updated:=replace(updated,'CASE source.reference WHEN ''Academy application: training organisation'' THEN ''partner'' ELSE ''trainer'' END',
 'CASE WHEN source.reference IN(''Academy application: training organisation'',''Academy application: partnership'') THEN ''partner'' ELSE ''trainer'' END');
 updated:=replace(updated,'status=excluded.status,platform_application_id=excluded.platform_application_id;', 'status=excluded.status,kind=CASE WHEN decision=''approved'' AND excluded.kind=''partner'' THEN ''partner'' ELSE academy_trainers.kind END,platform_application_id=excluded.platform_application_id;');
 IF old=updated THEN RAISE EXCEPTION 'TRAINER_APPLICATION_KIND_PATCH_MISMATCH';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('beauty.my_application_case()'::regprocedure) INTO old;
 updated:=replace(old,'WHERE a.user_id=actor ORDER BY',
 'WHERE a.user_id=actor AND r.reference IN(''Academy application: independent trainer'',''Academy application: training organisation'') ORDER BY');
 IF old=updated THEN RAISE EXCEPTION 'TRAINER_APPLICATION_READ_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
CREATE FUNCTION beauty.sync_professional_application(target uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE linked beauty.application_accounts;decision text;
BEGIN
 SELECT a.* INTO linked FROM beauty.application_accounts a JOIN beauty.support_requests r ON r.id=a.application_id WHERE a.application_id=target AND r.reference='Professional application: verification';
 IF NOT FOUND THEN RETURN;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('professional-application:'||linked.user_id,0));
 IF target IS DISTINCT FROM (SELECT a.application_id FROM beauty.application_accounts a JOIN beauty.support_requests r ON r.id=a.application_id JOIN beauty.application_decisions d ON d.application_id=a.application_id WHERE a.user_id=linked.user_id AND r.reference='Professional application: verification' ORDER BY d.decided_at DESC,d.revision DESC,a.application_id DESC LIMIT 1) THEN RETURN;END IF;
 IF NOT EXISTS(SELECT FROM beauty.professional_profiles p JOIN beauty.users u ON u.id=p.user_id JOIN beauty.user_roles ur ON ur.user_id=u.id AND ur.role='professional' WHERE p.id=linked.professional_id AND p.user_id=linked.user_id AND u.status='active' AND u.deleted_at IS NULL AND (u.restricted_until IS NULL OR u.restricted_until<=now())) THEN RAISE EXCEPTION 'APPLICATION_ACCOUNT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT d.decision INTO decision FROM beauty.application_decisions d WHERE d.application_id=target ORDER BY d.revision DESC LIMIT 1;
 IF decision IS NULL THEN RETURN;END IF;
 INSERT INTO beauty.professional_trust_status(professional_id,professional_verified) VALUES(linked.professional_id,decision='approved')
 ON CONFLICT(professional_id) DO UPDATE SET professional_verified=excluded.professional_verified;
 -- Deliberately preserve verification_status, identity/business badges,
 -- standing, Stripe charge/payout readiness and higher-risk service controls.
END $$;
REVOKE ALL ON FUNCTION beauty.sync_professional_application(uuid) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
ALTER FUNCTION beauty.owner_decide_application(uuid,text,text,integer) RENAME TO owner_decide_application_unified_base;
REVOKE ALL ON FUNCTION beauty.owner_decide_application_unified_base(uuid,text,text,integer) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.owner_decide_application(target uuid,next_decision text,why text,expected_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result integer;BEGIN
 result:=beauty.owner_decide_application_unified_base(target,next_decision,why,expected_revision);
 PERFORM beauty.sync_professional_application(target);RETURN result;
END $$;
ALTER FUNCTION beauty.link_my_application(uuid,text) RENAME TO link_my_application_unified_base;
REVOKE ALL ON FUNCTION beauty.link_my_application_unified_base(uuid,text) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.link_my_application(target uuid,receipt_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM beauty.link_my_application_unified_base(target,receipt_hash);PERFORM beauty.sync_professional_application(target);END $$;
CREATE FUNCTION beauty.my_application_case_by_id(target uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;hash text;result jsonb;
BEGIN
 SELECT id INTO actor FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active' AND deleted_at IS NULL AND (restricted_until IS NULL OR restricted_until<=now());
 SELECT r.access_hash INTO hash FROM beauty.application_accounts a JOIN beauty.support_requests r ON r.id=a.application_id WHERE a.application_id=target AND a.user_id=actor;
 IF actor IS NULL OR hash IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 result:=beauty.support_case(target,hash,false);
 RETURN result||jsonb_build_object('reference',(SELECT reference FROM beauty.support_requests WHERE id=target),'information_received_at',(SELECT information_received_at FROM beauty.application_accounts WHERE application_id=target));
END $$;
CREATE FUNCTION beauty.my_application_cases() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 SELECT id INTO actor FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active' AND deleted_at IS NULL AND (restricted_until IS NULL OR restricted_until<=now());
 IF actor IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_agg(beauty.my_application_case_by_id(a.application_id) ORDER BY r.created_at DESC) FROM beauty.application_accounts a JOIN beauty.support_requests r ON r.id=a.application_id WHERE a.user_id=actor),'[]'::jsonb);
END $$;
CREATE FUNCTION beauty.reply_my_application(target uuid,content text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;hash text;decision text;
BEGIN
 data:=beauty.my_application_case_by_id(target);
 SELECT d.decision INTO decision FROM beauty.application_decisions d WHERE d.application_id=target ORDER BY d.revision DESC LIMIT 1;
 IF decision IN('declined','revoked') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT access_hash INTO hash FROM beauty.support_requests WHERE id=target;
 PERFORM beauty.reply_support_case(target,hash,content,false);
 UPDATE beauty.application_accounts SET information_received_at=clock_timestamp() WHERE application_id=target;
END $$;
CREATE FUNCTION beauty.attach_my_application_evidence(target uuid,path text,caption text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;hash text;
BEGIN
 data:=beauty.my_application_case_by_id(target);
 SELECT access_hash INTO hash FROM beauty.support_requests WHERE id=target;
 RETURN beauty.attach_support_evidence(target,hash,path,caption);
END $$;
CREATE FUNCTION beauty.my_application_evidence_path(target uuid,file uuid) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;hash text;
BEGIN
 data:=beauty.my_application_case_by_id(target);
 SELECT access_hash INTO hash FROM beauty.support_requests WHERE id=target;
 RETURN beauty.support_evidence_path(target,file,hash,false);
END $$;
-- Report received information without changing or deleting the decision ledger.
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.owner_application_requests()'::regprocedure) INTO old;
 updated:=replace(old,'''created_at'',r.created_at)',
 '''created_at'',r.created_at,''information_received_at'',(SELECT information_received_at FROM beauty.application_accounts a WHERE a.application_id=r.id))');
 IF old=updated THEN RAISE EXCEPTION 'APPLICATION_INFORMATION_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
REVOKE ALL ON FUNCTION beauty.owner_decide_application(uuid,text,text,integer),beauty.link_my_application(uuid,text),beauty.my_application_case_by_id(uuid),beauty.my_application_cases(),beauty.reply_my_application(uuid,text),beauty.attach_my_application_evidence(uuid,text,text),beauty.my_application_evidence_path(uuid,uuid) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.owner_decide_application(uuid,text,text,integer),beauty.link_my_application(uuid,text),beauty.my_application_case_by_id(uuid),beauty.my_application_cases(),beauty.reply_my_application(uuid,text),beauty.attach_my_application_evidence(uuid,text,text),beauty.my_application_evidence_path(uuid,uuid) TO beauty_app;
ALTER FUNCTION beauty.support_case(uuid,text,boolean) RENAME TO support_case_unified_application_base;
REVOKE ALL ON FUNCTION beauty.support_case_unified_application_base(uuid,text,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.support_case(target uuid,token_hash text,staff boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb;received timestamptz;
BEGIN
 data:=beauty.support_case_unified_application_base(target,token_hash,staff);
 SELECT information_received_at INTO received FROM beauty.application_accounts WHERE application_id=target;
 IF received IS NOT NULL THEN
  data:=data||jsonb_build_object('information_received_at',received);
  IF data->'applicationDecision'->>'decision'='awaiting_information' AND received>(data->'applicationDecision'->>'decided_at')::timestamptz THEN
   data:=jsonb_set(data,'{applicationDecision,current_state}','"pending"'::jsonb);
  END IF;
 END IF;
 RETURN data;
END $$;
REVOKE ALL ON FUNCTION beauty.support_case(uuid,text,boolean) FROM PUBLIC,anon,authenticated,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.support_case(uuid,text,boolean) TO beauty_app,beauty_admin_ops,beauty_support_intake;
CREATE OR REPLACE FUNCTION beauty.application_notification(job uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('email',r.email,'decision',d.decision,'reference',r.reference) FROM beauty.support_email_jobs j JOIN beauty.support_requests r ON r.id=j.request_id JOIN beauty.application_decisions d ON d.application_id=j.request_id AND d.revision=j.application_revision WHERE j.id=job AND j.kind='applicant_decision' AND j.accepted_at IS NULL
$$;
