import type Stripe from "stripe";
export type OwnerServiceRefundPlan = {
  id: string;
  intent: string;
  amount: number;
  approvedAt: string;
  status: string;
  stripeRefundId?: string | null;
};
export function validateOwnerServiceRefund(
  plan: OwnerServiceRefundPlan,
  refund: Stripe.Refund,
) {
  const intent =
    typeof refund.payment_intent === "string"
      ? refund.payment_intent
      : refund.payment_intent?.id;
  if (
    refund.currency !== "gbp" ||
    intent !== plan.intent ||
    refund.amount !== plan.amount ||
    refund.metadata?.owner_service_refund_id !== plan.id
  )
    throw Error("REFUND_MISMATCH");
  return refund;
}
export async function executeOwnerServiceRefund(
  client: Stripe,
  plan: OwnerServiceRefundPlan,
  now = Date.now(),
) {
  if (plan.status === "pending" && plan.stripeRefundId)
    return validateOwnerServiceRefund(
      plan,
      await client.refunds.retrieve(plan.stripeRefundId),
    );
  if (plan.status !== "queued") return null;
  const approved = Date.parse(plan.approvedAt);
  if (
    !Number.isFinite(approved) ||
    approved > now ||
    now - approved >= 23 * 3600000
  )
    throw Error("REFUND_RECONCILIATION_REQUIRED");
  return validateOwnerServiceRefund(
    plan,
    await client.refunds.create(
      {
        payment_intent: plan.intent,
        amount: plan.amount,
        metadata: { owner_service_refund_id: plan.id },
      },
      { idempotencyKey: `glohaus-owner-service-refund-${plan.id}` },
    ),
  );
}
