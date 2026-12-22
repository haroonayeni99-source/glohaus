-- Dedicated Academy recipients. Never copy service-provider live bindings into QA.
CREATE TABLE beauty.academy_payment_accounts (
 trainer_id uuid PRIMARY KEY REFERENCES beauty.academy_trainers(user_id),
 stripe_account_id text UNIQUE CHECK(stripe_account_id ~ '^acct_[A-Za-z0-9]+$'),
 requested_at timestamptz NOT NULL DEFAULT now(),
 transfers_enabled boolean NOT NULL DEFAULT false,
 payouts_enabled boolean NOT NULL DEFAULT false,
 checked_at timestamptz
);
ALTER TABLE beauty.academy_payment_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_payment_accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_payment_accounts FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_connect_context(reserve boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.academy_actor(); t beauty.academy_trainers; a beauty.academy_payment_accounts;
BEGIN
 SELECT * INTO t FROM beauty.academy_trainers WHERE user_id=actor FOR UPDATE;
 IF t.status IS DISTINCT FROM 'verified' OR t.verified_until IS NULL OR t.verified_until<=now()
 THEN RAISE EXCEPTION 'VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
 IF reserve THEN INSERT INTO beauty.academy_payment_accounts(trainer_id) VALUES(actor) ON CONFLICT DO NOTHING; END IF;
 SELECT * INTO a FROM beauty.academy_payment_accounts WHERE trainer_id=actor;
 RETURN jsonb_build_object('trainerId',actor,'accountId',a.stripe_account_id,'requestedAt',a.requested_at);
END $$;
CREATE FUNCTION beauty.academy_connect_result(trainer uuid,account_ref text,can_transfer boolean,can_payout boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE beauty.academy_payment_accounts SET stripe_account_id=account_ref,
 transfers_enabled=can_transfer,payouts_enabled=can_payout,checked_at=now()
 WHERE trainer_id=trainer AND (stripe_account_id IS NULL OR stripe_account_id=account_ref);
 IF NOT FOUND THEN RAISE EXCEPTION 'CONNECT_ACCOUNT_MISMATCH'; END IF;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_connect_context(boolean),beauty.academy_connect_result(uuid,text,boolean,boolean) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
GRANT EXECUTE ON FUNCTION beauty.academy_connect_context(boolean) TO beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_connect_result(uuid,text,boolean,boolean) TO beauty_payment_worker;
-- Resolve a verified dedicated Academy recipient first. Existing service bindings
-- remain a compatibility fallback, without being copied or reassigned.
CREATE FUNCTION beauty.academy_trainer_destination(trainer uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT CASE WHEN EXISTS(SELECT FROM beauty.academy_payment_accounts WHERE trainer_id=trainer AND stripe_account_id IS NOT NULL) THEN
  (SELECT a.stripe_account_id FROM beauty.academy_payment_accounts a WHERE a.trainer_id=trainer AND a.transfers_enabled) ELSE
  (SELECT a.stripe_account_id FROM beauty.professional_payment_accounts a JOIN beauty.professional_profiles p ON p.id=a.professional_id
   WHERE p.user_id=trainer AND a.charges_enabled) END
 FROM beauty.academy_trainers t JOIN beauty.users u ON u.id=t.user_id WHERE t.user_id=trainer
 AND t.status='verified' AND t.verified_until>now() AND u.status='active' AND u.deleted_at IS NULL
 AND (u.restricted_until IS NULL OR u.restricted_until<=now())
$$;
REVOKE ALL ON FUNCTION beauty.academy_trainer_destination(uuid) FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
DO $$ DECLARE old text; updated text; BEGIN
 SELECT pg_get_functiondef('beauty.academy_settlement(uuid,text)'::regprocedure) INTO old;
 updated:=regexp_replace(old,'SELECT a.stripe_account_id INTO dest FROM beauty.professional_payment_accounts a.*?AND t.verified_until>now\(\);',
 'SELECT beauty.academy_trainer_destination(b.trainer_id) INTO dest;', 's');
 IF updated=old THEN RAISE EXCEPTION 'ACADEMY_DESTINATION_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
 SELECT pg_get_functiondef('beauty.academy_release_plan(uuid)'::regprocedure) INTO old;
 updated:=regexp_replace(old,'OR NOT EXISTS\(SELECT FROM beauty.academy_trainers t JOIN beauty.users u ON u.id=t.user_id.*?AND a.stripe_account_id=f.destination\)',
 'OR beauty.academy_trainer_destination(b.trainer_id) IS DISTINCT FROM f.destination', 's');
 IF updated=old THEN RAISE EXCEPTION 'ACADEMY_RELEASE_DESTINATION_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
END $$;
