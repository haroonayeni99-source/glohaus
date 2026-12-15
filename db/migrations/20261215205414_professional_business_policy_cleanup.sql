-- Remove only policies introduced by the preceding migration which duplicate
-- existing, identical worker SELECT policies. Privileges and row visibility
-- remain unchanged; no application/customer policy is removed.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='beauty' AND tablename='booking_disputes' AND policyname='booking_disputes_financial_worker_read' AND cmd='SELECT' AND qual='true' AND roles=ARRAY['beauty_financial_worker']::name[]) OR
 NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='beauty' AND tablename='marketing_preferences' AND policyname='notification_internal_read' AND cmd='SELECT' AND qual='true' AND roles=ARRAY['beauty_notification_ops']::name[]) THEN
  RAISE EXCEPTION 'Expected existing worker policies are missing';
 END IF;
END $$;
DROP POLICY recorded_payment_dispute_read ON beauty.booking_disputes;
DROP POLICY rebooking_marketing_choice ON beauty.marketing_preferences;
