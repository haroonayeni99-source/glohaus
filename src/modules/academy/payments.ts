import "server-only";
import Stripe from "stripe";
import { z } from "zod";
import { AccessError } from "@/modules/accounts/domain";
import { withPaymentWorker } from "@/modules/payments/worker";

export type Quote = {
  amount: number;
  stage: "initial" | "balance";
  method: "deposit" | "full" | "klarna";
  deadline: number;
};
export type Settlement = {
  amount: number;
  destination: string | null;
  receipts: { intent: string; amount: number }[];
};

// Test credentials cannot enable Academy payments on the production target.
function configuredTestKey() {
  const key = process.env.ACADEMY_STRIPE_TEST_SECRET;
  if (process.env.VERCEL_ENV === "production" ||
      process.env.ACADEMY_TEST_PAYMENTS !== "true" ||
      !key?.startsWith("sk_test_") ||
      !process.env.ACADEMY_STRIPE_TEST_WEBHOOK_SECRET) return null;
  return key;
}

export function academyPaymentsReady() {
  return configuredTestKey() !== null;
}

export function academyProcessor() {
  const key = configuredTestKey();
  if (!key) throw new AccessError("UNAVAILABLE", 503);
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 10000 });
}

export function academyCheckout(
  bookingId: string,
  q: Quote,
  origin: string,
  now = Math.floor(Date.now() / 1000),
) {
  if (
    q.deadline <= now ||
    !Number.isSafeInteger(q.amount) ||
    q.amount < 1 ||
    (q.method === "klarna" && process.env.ACADEMY_KLARNA_APPROVED !== "true")
  )
    throw new AccessError("UNAVAILABLE", 409);
  const metadata = { academy_booking: bookingId, academy_stage: q.stage };
  const redirect = origin + "/academy/bookings?checkout=";
  // Balance payments can be retried on later days. A duplicate capture is
  // reconciled by intent and refunded rather than increasing the paid amount.
  const expires =
    q.deadline >= now + 1860 && q.deadline <= now + 86400
      ? q.deadline
      : undefined;
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "payment",
    payment_method_types: q.method === "klarna" ? ["klarna"] : ["card"],
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "gbp",
          unit_amount: q.amount,
          product_data: {
            name:
              "GLOHAUS Academy " +
              (q.stage === "balance"
                ? "course balance"
                : q.method === "deposit"
                  ? "course deposit"
                  : "course"),
          },
        },
      },
    ],
    success_url: redirect + "returned",
    cancel_url: redirect + "cancelled",
    expires_at: expires,
    metadata,
    payment_intent_data: { metadata, transfer_group: "academy_" + bookingId },
  };
  return {
    params,
    key: [
      "academy",
      bookingId,
      q.stage,
      expires ?? Math.floor(now / 82800),
    ].join("-"),
  };
}

async function worker<T>(sql: string, params: unknown[]) {
  return withPaymentWorker(
    async (db) => (await db.query<{ result: T }>(sql, params)).rows[0].result,
  );
}

const reference = (s: string | { id: string } | null | undefined) =>
  typeof s === "string" ? s : s?.id;
async function review(intent: string) {
  await worker("SELECT beauty.academy_review_payment($1) AS result", [intent]);
}
async function recordRefund(r: Stripe.Refund) {
  const intent = reference(r.payment_intent);
  if (!intent || r.currency !== "gbp") return;
  await worker("SELECT beauty.academy_refund_result($1,$2,$3,$4) AS result", [
    intent,
    r.id,
    r.amount,
    r.status ?? "unknown",
  ]);
}
async function refund(client: Stripe, intent: string, amount: number) {
  const r = await client.refunds.create(
    { payment_intent: intent, amount },
    { idempotencyKey: "academy-refund-" + intent },
  );
  if (
    reference(r.payment_intent) !== intent ||
    r.amount !== amount ||
    r.currency !== "gbp"
  )
    throw new Error("REFUND_MISMATCH");
  await recordRefund(r);
  if (r.status !== "succeeded" && r.status !== "pending")
    throw new Error("REFUND_REVIEW");
}
export async function settleAcademy(
  client: Stripe,
  id: string,
  action: "payout" | "refund",
  plan: Settlement,
) {
  if (!plan.receipts?.length) throw new AccessError("UNAVAILABLE", 409);
  if (action === "refund") {
    for (const r of plan.receipts) await refund(client, r.intent, r.amount);
    return;
  }
  if (!plan.destination || plan.amount <= 0)
    throw new AccessError("UNAVAILABLE", 409);
  // Recheck captured charges in case an external refund or dispute event is delayed.
  for (const receipt of plan.receipts) {
    const intent = await client.paymentIntents.retrieve(receipt.intent, {
      expand: ["latest_charge"],
    });
    const charge = intent.latest_charge;
    if (
      !charge ||
      typeof charge === "string" ||
      charge.disputed ||
      charge.amount_refunded ||
      !charge.paid ||
      !charge.captured ||
      charge.currency !== "gbp" ||
      charge.amount !== receipt.amount ||
      charge.livemode
    ) {
      await review(receipt.intent);
      throw new AccessError("UNAVAILABLE", 409);
    }
  }
  const transfer = await client.transfers.create(
    {
      amount: plan.amount,
      currency: "gbp",
      destination: plan.destination,
      transfer_group: "academy_" + id,
      metadata: { academy_booking: id },
    },
    { idempotencyKey: "academy-transfer-" + id },
  );
  if (transfer.livemode || transfer.currency !== "gbp" || transfer.reversed)
    throw new Error("TRANSFER_MISMATCH");
  await worker("SELECT beauty.academy_transfer_result($1,$2,$3,$4) AS result", [
    id,
    transfer.id,
    reference(transfer.destination),
    transfer.amount,
  ]);
}

export async function academyEvent(client: Stripe, event: Stripe.Event) {
  if (event.livemode || event.account) throw new AccessError("FORBIDDEN", 403);
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const s = event.data.object;
    if (!s.metadata?.academy_booking || s.payment_status !== "paid") return;
    const id = z.string().uuid().parse(s.metadata.academy_booking);
    const stage = z
      .enum(["initial", "balance"])
      .parse(s.metadata.academy_stage);
    const intent = reference(s.payment_intent);
    if (
      !intent ||
      s.mode !== "payment" ||
      s.currency !== "gbp" ||
      !s.amount_total ||
      s.livemode
    )
      throw new Error("ACADEMY_PAYMENT_MISMATCH");
    const outcome = await worker<string>(
      "SELECT beauty.academy_record_payment($1,$2,$3,$4,$5) AS result",
      [id, stage, s.amount_total, s.id, intent],
    );
    if (outcome === "refund") await refund(client, intent, s.amount_total);
    if (outcome === "review") await review(intent);
  } else if (
    event.type === "refund.created" ||
    event.type === "refund.updated" ||
    event.type === "refund.failed"
  ) {
    await recordRefund(event.data.object);
  } else if (
    event.type === "charge.dispute.created" ||
    event.type === "charge.dispute.updated" ||
    event.type === "charge.dispute.closed"
  ) {
    const intent = reference(event.data.object.payment_intent);
    if (intent) await review(intent);
  }
}
