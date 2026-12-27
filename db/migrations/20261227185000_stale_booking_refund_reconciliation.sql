-- An uncertain queued refund must be reconciled before the provider's
-- idempotency retention window expires; it must never become a new charge-back.
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.resolve_refund_appeal_with_authority(uuid,boolean,integer,text)'::regprocedure) INTO old;
 updated:=replace(old,') THEN RETURN jsonb_build_object(''decisionId'',d.id,',
 ') THEN IF d.status=''queued'' AND (d.overridden_at IS NULL OR d.overridden_at<=now()-interval ''23 hours'') THEN RAISE EXCEPTION ''REFUND_RECONCILIATION_REQUIRED'' USING ERRCODE=''22023'';END IF; RETURN jsonb_build_object(''decisionId'',d.id,');
 IF old=updated THEN RAISE EXCEPTION 'BOOKING_REFUND_RECONCILIATION_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
