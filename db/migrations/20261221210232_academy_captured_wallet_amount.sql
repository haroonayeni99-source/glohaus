-- Display only captured provider earnings; unpaid course balances are not wallet funds.
CREATE OR REPLACE FUNCTION beauty.academy_payment_summary(target uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('pricePence',f.gross,'paidPence',f.paid,'balancePence',f.gross-f.paid,'balanceDueAt',f.due_at,
 'settlement',f.settlement,'feePence',CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN f.fee END,
 'refundedPence',f.refunded_pence,'providerPence',CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN f.paid-round(f.fee::numeric*f.paid/f.gross)::integer-f.provider_refunded_pence END,'expectedReleaseAt',c.ends_at+interval '24 hours',
 'stripeSettlementStatus',(SELECT CASE WHEN bool_and(stripe_settlement_status='available') THEN 'available' WHEN bool_or(stripe_settlement_status='pending') THEN 'pending' ELSE 'unconfirmed' END FROM beauty.academy_receipts WHERE booking_id=target),'processingFeePence',CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN (SELECT sum(provider_fee_pence) FROM beauty.academy_receipts WHERE booking_id=target) END,'stripeTransferStatus',CASE WHEN f.transfer_id IS NOT NULL THEN 'transferred' ELSE 'not_transferred' END,'bankPayoutStatus','unconfirmed',
 'refunds',coalesce((SELECT jsonb_agg(jsonb_build_object('amountPence',r.amount,'status',r.status,'initiatedAt',r.initiated_at,'recoveryStatus',
  CASE WHEN NOT EXISTS(SELECT FROM beauty.users WHERE auth_id=beauty.auth_id() AND id=b.learner_id) THEN r.recovery_status END) ORDER BY r.created_at)
  FROM beauty.academy_refund_operations r WHERE r.booking_id=target),'[]'::jsonb))
 FROM beauty.academy_finance f JOIN beauty.academy_bookings b ON b.id=f.booking_id JOIN beauty.academy_courses c ON c.id=b.course_id WHERE f.booking_id=target
$$;
CREATE INDEX academy_case_messages_case_created ON beauty.academy_case_messages(case_id,created_at);
CREATE INDEX academy_instructors_organisation ON beauty.academy_instructors(organisation_id);
CREATE INDEX academy_refund_operations_booking ON beauty.academy_refund_operations(booking_id);
CREATE INDEX academy_refund_operations_intent ON beauty.academy_refund_operations(intent);
