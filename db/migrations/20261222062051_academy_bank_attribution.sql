CREATE TABLE beauty.academy_bank_attribution (
 booking_id uuid PRIMARY KEY REFERENCES beauty.academy_bookings,
 destination text NOT NULL, transfer_id text NOT NULL UNIQUE, payout_id text NOT NULL,
 status text NOT NULL CHECK(status IN ('pending','in_transit','paid','failed','canceled')),
 evidence_kind text NOT NULL CHECK(evidence_kind IN ('automatic_membership','tagged_manual')),
 checked_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE beauty.academy_bank_attribution ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.academy_bank_attribution FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.academy_bank_attribution FROM PUBLIC,anon,authenticated,beauty_app,beauty_payment_worker;
CREATE FUNCTION beauty.academy_bank_plan(account_ref text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('bookingId',booking_id,'transferId',transfer_id,'amount',transfer_amount_pence)),'[]'::jsonb)
 FROM beauty.academy_finance WHERE destination=account_ref AND transfer_id IS NOT NULL
$$;
CREATE FUNCTION beauty.academy_bank_result(target uuid,account_ref text,transfer_ref text,payout_ref text,result text,evidence text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM beauty.academy_finance WHERE booking_id=target AND destination=account_ref AND transfer_id=transfer_ref FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BANK_ATTRIBUTION_MISMATCH'; END IF;
 INSERT INTO beauty.academy_bank_attribution(booking_id,destination,transfer_id,payout_id,status,evidence_kind)
 VALUES(target,account_ref,transfer_ref,payout_ref,result,evidence)
 ON CONFLICT(booking_id) DO UPDATE SET status=excluded.status,checked_at=now()
 WHERE academy_bank_attribution.destination=excluded.destination AND academy_bank_attribution.transfer_id=excluded.transfer_id
 AND academy_bank_attribution.payout_id=excluded.payout_id AND academy_bank_attribution.evidence_kind=excluded.evidence_kind;
 IF NOT FOUND THEN RAISE EXCEPTION 'BANK_ATTRIBUTION_REVIEW'; END IF;
END $$;
REVOKE ALL ON FUNCTION beauty.academy_bank_plan(text),beauty.academy_bank_result(uuid,text,text,text,text,text) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.academy_bank_plan(text),beauty.academy_bank_result(uuid,text,text,text,text,text) TO beauty_payment_worker;
DO $$ DECLARE old text; updated text; BEGIN
 SELECT pg_get_functiondef('beauty.academy_payment_summary(uuid)'::regprocedure) INTO old;
 updated:=replace(old,$old$'bankPayoutStatus','unconfirmed'$old$,
 $new$'bankPayoutStatus',coalesce((SELECT status FROM beauty.academy_bank_attribution WHERE booking_id=target),'unconfirmed')$new$);
 IF old=updated THEN RAISE EXCEPTION 'ACADEMY_BANK_SUMMARY_PATCH_MISMATCH'; END IF;
 EXECUTE updated;
END $$;
