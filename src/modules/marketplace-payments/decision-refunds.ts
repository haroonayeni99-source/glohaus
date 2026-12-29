import type Stripe from "stripe";
export type RefundDecision = { id: string; amountPence: number; paymentIntentId: string; status: string };
/** Preserve existing service/product decision keys and metadata. Caller supplies
 * an authorised database decision; ledger writes must follow validated results. */
export async function refundDecision(client: Stripe, source: "service" | "product", decision: RefundDecision) {
  if (decision.status !== "queued" || !decision.id || !decision.paymentIntentId ||
      !Number.isSafeInteger(decision.amountPence) || decision.amountPence <= 0)
    throw new Error("INVALID_REFUND_DECISION");
  const field = source === "product" ? "product_order_refund_id" : "refund_decision_id";
  const refund = await client.refunds.create({ payment_intent: decision.paymentIntentId, amount: decision.amountPence,
    metadata: { [field]: decision.id } }, { idempotencyKey: source === "product" ? `glohaus-product-refund-${decision.id}` : `glohaus-refund-${decision.id}` });
  const intent = typeof refund.payment_intent === "string" ? refund.payment_intent : refund.payment_intent?.id;
  if (intent !== decision.paymentIntentId || refund.amount !== decision.amountPence || refund.currency !== "gbp" || refund.metadata?.[field] !== decision.id)
    throw new Error("REFUND_MISMATCH");
  return refund;
}
