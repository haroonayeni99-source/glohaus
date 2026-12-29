-- Do not resend an uncertain queued refund once the processor idempotency
-- retention window is approaching its limit. Reconcile the original first.
DO $$ DECLARE old text;updated text;BEGIN
 SELECT pg_get_functiondef('beauty.admin_product_refund_with_authority(uuid,text)'::regprocedure) INTO old;
 updated:=replace(old,'IF FOUND THEN',E'IF FOUND THEN\n  IF d.status=''queued'' AND d.created_at<=now()-interval ''23 hours'' THEN RAISE EXCEPTION ''REFUND_RECONCILIATION_REQUIRED'' USING ERRCODE=''22023'';END IF;');
 IF old=updated THEN RAISE EXCEPTION 'PRODUCT_REFUND_AGE_PATCH_MISMATCH';END IF;EXECUTE updated;
 SELECT pg_get_functiondef('beauty.marketplace_resolution_overview(boolean,timestamptz,text)'::regprocedure) INTO old;
 updated:=replace(old,'''/professional/finances''','''/professional/wallet''');
 IF old=updated THEN RAISE EXCEPTION 'RESOLUTION_WALLET_LINK_PATCH_MISMATCH';END IF;EXECUTE updated;
END $$;
