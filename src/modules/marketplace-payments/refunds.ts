import type Stripe from "stripe";

export type ApprovedRefund = {
  id: string;
  intent: string;
  amount: number;
  approvedAt: string;
  transferId: string | null;
  recoveryPence: number;
  needsRecovery: boolean;
};
export type RecoveryOutcome = {
  status: "recovered" | "shortfall" | "unknown";
  amount: number;
  reversalId: string | null;
};
/** Plans must come from a durable, authorised decision, never a client payload.
 * Recovery is independent of the original-method refund. Stripe processing or
 * balance failures still need operational retries and platform funding. */
export async function executeApprovedRefund(
  stripe: Stripe,
  plan: ApprovedRefund,
  records: {
    recovery: (result: RecoveryOutcome) => Promise<void>;
    refund: (result: Stripe.Refund) => Promise<void>;
  },
  now = Date.now(),
) {
  const approvedAt = Date.parse(plan.approvedAt);
  if (!plan.id || !plan.intent || !Number.isSafeInteger(plan.amount) || plan.amount <= 0 ||
      !Number.isSafeInteger(plan.recoveryPence) || plan.recoveryPence < 0 || plan.recoveryPence > plan.amount ||
      !Number.isFinite(approvedAt) || approvedAt > now || now - approvedAt >= 23 * 3600000)
    throw new Error("REFUND_RECONCILIATION_REQUIRED");
  if (plan.needsRecovery && plan.recoveryPence > 0) {
    let recovery: RecoveryOutcome = { status: "unknown", amount: plan.recoveryPence, reversalId: null };
    if (plan.transferId) {
      try {
        const reversal = await stripe.transfers.createReversal(plan.transferId, {
          amount: plan.recoveryPence, metadata: { glohaus_refund_operation: plan.id },
        }, { idempotencyKey: `glohaus-recovery-${plan.id}` });
        if (reversal.amount !== plan.recoveryPence || reversal.transfer !== plan.transferId)
          throw new Error("REVERSAL_MISMATCH");
        recovery = { status: "recovered", amount: reversal.amount, reversalId: reversal.id };
      } catch (error) {
        // An unknown outcome is not a rejection: preserve it for reconciliation.
        const stripeError = error as { type?: string; statusCode?: number; code?: string };
        if (stripeError.type === "StripeInvalidRequestError" && stripeError.statusCode === 400 && stripeError.code !== "idempotency_key_in_use")
          recovery.status = "shortfall";
      }
    }
    await records.recovery(recovery);
  }
  const refund = await stripe.refunds.create({
    payment_intent: plan.intent, amount: plan.amount,
    metadata: { glohaus_refund_operation: plan.id },
  }, { idempotencyKey: `glohaus-refund-operation-${plan.id}` });
  const intent = typeof refund.payment_intent === "string" ? refund.payment_intent : refund.payment_intent?.id;
  if (intent !== plan.intent || refund.amount !== plan.amount || refund.currency !== "gbp")
    throw new Error("REFUND_MISMATCH");
  await records.refund(refund);
  return refund;
}
