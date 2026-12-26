import type Stripe from "stripe";
/** All marketplaces charge the platform first. No automatic destination transfer
 * or application fee is attached to a separate-charges-and-transfers checkout.
 * Callers keep their existing immutable quotes and webhook metadata contracts. */
export function marketplacePaymentIntent(
  group: "booking" | "shop" | "academy",
  reference: string,
  metadata: Record<string, string>,
): Stripe.Checkout.SessionCreateParams.PaymentIntentData {
  if (!reference || reference.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(reference))
    throw new Error("INVALID_PAYMENT_REFERENCE");
  return { transfer_group: `${group}_${reference}`, metadata };
}
