import { marketplacePaymentIntent } from "@/modules/marketplace-payments/checkout";
import { releaseAvailable } from "@/modules/release-control/server";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  attachShopCheckoutSession,
  prepareShopCheckout,
  releaseUnattachedShopCheckout,
  shopCartPayoutsReady,
} from "@/modules/shop/repository";
import { paymentReady, stripe } from "@/modules/payments/stripe";
import { paymentReturnOrigin } from "@/modules/payments/return-url";

export async function POST(request: Request) {
  let checkoutId: string | null = null;
  let stripeSessionId: string | null = null;

  try {
    assertSameOrigin(request);
    if (!(await releaseAvailable("marketplace-products", true)))
      throw new AccessError("UNAVAILABLE", 409);
    if (!paymentReady()) throw new AccessError("UNAVAILABLE", 503);

    const prepared = await withAccount("customer", async (db, account) => {
      if (!(await shopCartPayoutsReady(db)))
        throw new AccessError("INVALID_REQUEST", 409);
      return {
        checkout: await prepareShopCheckout(db),
        email: account.email,
      };
    });
    checkoutId = prepared.checkout.id;
    if (
      prepared.checkout.fulfilmentKind === "digital" &&
      process.env.DIGITAL_PRODUCT_DELIVERY_ENABLED !== "true"
    )
      throw new AccessError("UNAVAILABLE", 409);

    if (prepared.checkout.stripeSessionId) {
      const existing = await stripe().checkout.sessions.retrieve(
        prepared.checkout.stripeSessionId,
      );
      if (existing.status === "open" && existing.url)
        return json({ url: existing.url });
      if (existing.status === "complete")
        return json({ url: "/account/orders?checkout=processing" });
      throw new AccessError("INVALID_REQUEST", 409);
    }

    const origin = paymentReturnOrigin(request);
    const expiresAt = Math.floor(Date.now() / 1000) + 30 * 60;

    const session = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        customer_email: prepared.email,
        billing_address_collection: "auto",
        shipping_address_collection:
          prepared.checkout.fulfilmentKind === "digital"
            ? undefined
            : { allowed_countries: ["GB"] },
        line_items: prepared.checkout.items.map((item) => ({
          quantity: item.quantity,
          price_data: {
            currency: "gbp",
            unit_amount: item.pricePence,
            product_data: {
              name: item.name,
              description: `Sold by ${item.professionalName}`,
            },
          },
        })),
        metadata: {
          glohaus_shop_checkout_id: prepared.checkout.id,
        },
        payment_intent_data: marketplacePaymentIntent(
          "shop",
          prepared.checkout.id,
          { glohaus_shop_checkout_id: prepared.checkout.id },
        ),
        integration_identifier: prepared.checkout.integrationIdentifier,
        expires_at: expiresAt,
        success_url: `${origin}/account/orders?checkout=success`,
        cancel_url: `${origin}/cart?checkout=cancelled`,
      },
      { idempotencyKey: `shop-checkout-${prepared.checkout.id}` },
    );

    if (!session.url) throw new AccessError("UNAVAILABLE", 503);
    stripeSessionId = session.id;

    await withAccount("customer", (db) =>
      attachShopCheckoutSession(db, prepared.checkout.id, session.id),
    );

    return json({ url: session.url }, 201);
  } catch (error) {
    if (stripeSessionId) {
      try {
        await stripe().checkout.sessions.expire(stripeSessionId);
      } catch {
        // Stock release still proceeds; an expired or already-completed
        // provider session is reconciled by the signed Stripe webhook.
      }
    }
    if (checkoutId)
      try {
        await withAccount("customer", (db) =>
          releaseUnattachedShopCheckout(db, checkoutId!),
        );
      } catch {}
    return apiError(error);
  }
}
