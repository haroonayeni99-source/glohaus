-- Attribution is a prospective audit record, never a new balance, fee or money
-- instruction. Historic mixed pools without source evidence stay unconfirmed.
CREATE TABLE beauty.payout_allocation_cutover(id boolean PRIMARY KEY DEFAULT true CHECK(id),started_at timestamptz NOT NULL DEFAULT now());
INSERT INTO beauty.payout_allocation_cutover DEFAULT VALUES;
CREATE TABLE beauty.marketplace_payout_allocations(
 payout_kind text NOT NULL CHECK(payout_kind IN('financial','academy')),payout_id uuid NOT NULL,
 marketplace text NOT NULL CHECK(marketplace IN('service','product','academy')),original_id uuid NOT NULL,
 release_transaction_id uuid REFERENCES beauty.financial_ledger_transactions(id),amount_pence integer NOT NULL CHECK(amount_pence>0),
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(payout_kind,payout_id,marketplace,original_id),
 CHECK((payout_kind='financial' AND release_transaction_id IS NOT NULL AND marketplace IN('service','product')) OR (payout_kind='academy' AND release_transaction_id IS NULL AND marketplace='academy'))
);
CREATE TABLE beauty.financial_payout_allocation_manifests(
 payout_id uuid PRIMARY KEY REFERENCES beauty.financial_payouts(id),requested_pence integer NOT NULL CHECK(requested_pence>0),
 attributed_pence integer NOT NULL CHECK(attributed_pence>=0 AND attributed_pence<=requested_pence),created_at timestamptz NOT NULL DEFAULT now()
);
DO $$ DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['payout_allocation_cutover','marketplace_payout_allocations','financial_payout_allocation_manifests'] LOOP
 EXECUTE format('ALTER TABLE beauty.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('ALTER TABLE beauty.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON beauty.%I FROM PUBLIC,anon,authenticated,beauty_app',t);
 EXECUTE format('GRANT SELECT,INSERT ON beauty.%I TO beauty_financial_worker',t);
 EXECUTE format('CREATE POLICY source_allocation_finance ON beauty.%I TO beauty_financial_worker USING(true) WITH CHECK(true)',t);
 END LOOP;END $$;
CREATE FUNCTION beauty.allocate_my_payout_sources(target uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pro uuid;payout beauty.financial_payouts;manifest beauty.financial_payout_allocation_manifests;source record;remaining integer;available bigint;take integer;
BEGIN
 SELECT p.id INTO pro FROM beauty.professional_profiles p JOIN beauty.users u ON u.id=p.user_id WHERE u.auth_id=beauty.auth_id() AND u.status='active';
 IF pro IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(pro::text,0));
 SELECT * INTO payout FROM beauty.financial_payouts WHERE id=target AND professional_id=pro FOR UPDATE;
 IF payout.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT * INTO manifest FROM beauty.financial_payout_allocation_manifests WHERE payout_id=target;
 IF manifest.payout_id IS NOT NULL THEN RETURN to_jsonb(manifest); END IF;
 -- Never retrofit past requested withdrawals or interpret amount equality as proof.
 IF payout.status<>'requested' OR payout.created_at<(SELECT started_at FROM beauty.payout_allocation_cutover) THEN RETURN jsonb_build_object('payoutId',target,'attribution','unconfirmed'); END IF;
 remaining:=payout.requested_pence;
 FOR source IN
 SELECT t.id,t.reference_type,t.reference_id,t.posted_at,(-sum(e.amount_pence))::bigint AS released
 FROM beauty.financial_ledger_transactions t JOIN beauty.financial_ledger_entries e ON e.transaction_id=t.id JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id
 WHERE t.professional_id=pro AND t.kind='release' AND t.reference_type IN('booking','product_order') AND t.reference_id IS NOT NULL AND a.code='professional_available'
 AND t.posted_at>=(SELECT started_at FROM beauty.payout_allocation_cutover)
 AND NOT beauty.payment_under_review(CASE WHEN t.reference_type='booking' THEN 'booking' ELSE 'order' END,t.reference_id)
 -- An earlier unattributed pool debit obscures the source. Do not invent FIFO
 -- attribution for history or treat later earnings as recovered historic funds.
 AND NOT EXISTS(SELECT 1 FROM beauty.financial_ledger_transactions debit JOIN beauty.financial_ledger_entries de ON de.transaction_id=debit.id JOIN beauty.financial_ledger_accounts da ON da.id=de.account_id
 WHERE debit.professional_id=pro AND debit.posted_at>=t.posted_at AND da.code='professional_available' AND de.amount_pence>0
 AND NOT(debit.reference_type='payout' AND debit.reference_id=target)
 AND NOT(debit.reference_type=t.reference_type AND debit.reference_id=t.reference_id)
 AND NOT EXISTS(SELECT 1 FROM beauty.financial_payout_allocation_manifests m WHERE debit.reference_type='payout' AND m.payout_id=debit.reference_id AND m.attributed_pence=m.requested_pence))
 GROUP BY t.id ORDER BY t.posted_at,t.id
 LOOP
 SELECT source.released-coalesce((SELECT sum(x.amount_pence) FROM beauty.marketplace_payout_allocations x WHERE x.release_transaction_id=source.id AND NOT EXISTS(SELECT 1 FROM beauty.financial_payouts reversed WHERE reversed.id=x.payout_id AND x.payout_kind='financial' AND reversed.status IN('failed','cancelled') AND (SELECT coalesce(-sum(re.amount_pence),0) FROM beauty.financial_ledger_transactions rt JOIN beauty.financial_ledger_entries re ON re.transaction_id=rt.id JOIN beauty.financial_ledger_accounts ra ON ra.id=re.account_id WHERE rt.reference_type='payout' AND rt.reference_id=reversed.id AND ra.code='professional_available' AND re.amount_pence<0)>=reversed.requested_pence)),0)
 -coalesce((SELECT sum(e.amount_pence) FROM beauty.financial_ledger_transactions t JOIN beauty.financial_ledger_entries e ON e.transaction_id=t.id JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id WHERE t.reference_type=source.reference_type AND t.reference_id=source.reference_id AND t.posted_at>=source.posted_at AND a.code='professional_available' AND e.amount_pence>0),0) INTO available;
 take:=least(remaining,greatest(0,available))::integer;
 IF take>0 THEN INSERT INTO beauty.marketplace_payout_allocations(payout_kind,payout_id,marketplace,original_id,release_transaction_id,amount_pence) VALUES('financial',target,CASE WHEN source.reference_type='booking' THEN 'service' ELSE 'product' END,source.reference_id,source.id,take);remaining:=remaining-take; END IF;
 EXIT WHEN remaining=0;
 END LOOP;
 INSERT INTO beauty.financial_payout_allocation_manifests(payout_id,requested_pence,attributed_pence) VALUES(target,payout.requested_pence,payout.requested_pence-remaining) RETURNING * INTO manifest;
 RETURN to_jsonb(manifest);
END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_financial_worker;
ALTER FUNCTION beauty.allocate_my_payout_sources(uuid) OWNER TO beauty_financial_worker;
REVOKE CREATE ON SCHEMA beauty FROM beauty_financial_worker;
REVOKE ALL ON FUNCTION beauty.allocate_my_payout_sources(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.allocate_my_payout_sources(uuid) TO beauty_app;
CREATE FUNCTION beauty.allocate_verified_academy_bank_source() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE finance beauty.academy_finance;
BEGIN
 SELECT * INTO finance FROM beauty.academy_finance WHERE booking_id=NEW.booking_id;
 IF finance.approved_at IS NOT NULL AND finance.transfer_id=NEW.transfer_id AND finance.destination=NEW.destination AND finance.transfer_amount_pence>0 THEN
 INSERT INTO beauty.marketplace_payout_allocations(payout_kind,payout_id,marketplace,original_id,amount_pence) VALUES('academy',NEW.booking_id,'academy',NEW.booking_id,finance.transfer_amount_pence) ON CONFLICT DO NOTHING;
 END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION beauty.allocate_verified_academy_bank_source() FROM PUBLIC,anon,authenticated,beauty_app;
CREATE TRIGGER academy_verified_bank_source AFTER INSERT ON beauty.academy_bank_attribution FOR EACH ROW EXECUTE FUNCTION beauty.allocate_verified_academy_bank_source();
CREATE FUNCTION beauty.owner_payout_source_reconciliation() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM beauty.require_owner();
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(entry)) FROM(
 SELECT 'financial'::text AS kind,p.id AS payout_id,p.requested_pence,p.bank_amount_pence,p.withdrawal_fee_pence,coalesce(m.attributed_pence,0) AS attributed_pence,
 CASE WHEN m.attributed_pence=p.requested_pence THEN 'confirmed' ELSE 'unconfirmed' END AS attribution,
 p.created_at,p.provider_transfer_id,p.provider_payout_id,CASE WHEN p.provider_payout_id IS NULL THEN 'unconfirmed' ELSE p.status END AS bank_status,
 coalesce((SELECT jsonb_agg(jsonb_build_object('marketplace',a.marketplace,'originalId',a.original_id,'releaseTransactionId',a.release_transaction_id,'amountPence',a.amount_pence)) FROM beauty.marketplace_payout_allocations a WHERE a.payout_kind='financial' AND a.payout_id=p.id),'[]'::jsonb) AS sources
 FROM beauty.financial_payouts p LEFT JOIN beauty.financial_payout_allocation_manifests m ON m.payout_id=p.id
 UNION ALL
 SELECT 'academy',f.booking_id,coalesce(f.transfer_amount_pence,0),coalesce(f.transfer_amount_pence,0),0,coalesce(a.amount_pence,0),CASE WHEN a.amount_pence=f.transfer_amount_pence THEN 'confirmed' ELSE 'unconfirmed' END,
 f.approved_at,f.transfer_id,b.payout_id,coalesce(b.status,'unconfirmed'),CASE WHEN a.payout_id IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('marketplace','academy','originalId',f.booking_id,'amountPence',a.amount_pence,'evidence',b.evidence_kind)) END
 FROM beauty.academy_finance f LEFT JOIN beauty.academy_bank_attribution b ON b.booking_id=f.booking_id LEFT JOIN beauty.marketplace_payout_allocations a ON a.payout_kind='academy' AND a.payout_id=f.booking_id
 ORDER BY created_at DESC NULLS LAST,payout_id LIMIT 200)entry),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION beauty.owner_payout_source_reconciliation() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beauty.owner_payout_source_reconciliation() TO beauty_app;
