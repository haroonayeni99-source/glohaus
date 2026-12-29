import { academyTestEnvironment } from "./test-environment";
import { executeApprovedRefund, type ApprovedRefund } from "@/modules/marketplace-payments/refunds";
import { marketplacePaymentIntent } from "@/modules/marketplace-payments/checkout";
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
  operations?: (ApprovedRefund & { status: string })[];
  amount: number;
  destination: string | null;
  receipts: { intent: string; amount: number; refundedPence?: number }[];
};

// Test credentials cannot enable Academy payments on the production target.
function configuredTestKey() {
  const key = process.env.ACADEMY_STRIPE_TEST_SECRET;
  if (!academyTestEnvironment() ||
      process.env.ACADEMY_TEST_PAYMENTS !== "true" ||
      !(key?.startsWith("sk_test_") || key?.startsWith("rk_test_")) ||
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
    (q.method === "klarna" && (process.env.ACADEMY_KLARNA_APPROVED !== "true" || !process.env.ACADEMY_KLARNA_TEST_CONFIGURATION?.startsWith("pmc_")))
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
    ...(q.method === "klarna"
      ? { payment_method_configuration: process.env.ACADEMY_KLARNA_TEST_CONFIGURATION }
      : { excluded_payment_method_types: ["klarna"] as Stripe.Checkout.SessionCreateParams.ExcludedPaymentMethodType[] }),
    integration_identifier: "glohaus_academy_" + bookingId.replace(/-/g, "").slice(0, 8).replace(/[0-9]/g, digit => String.fromCharCode(97 + Number(digit))),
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
    payment_intent_data: marketplacePaymentIntent("academy", bookingId, metadata),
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
  if (r.metadata?.glohaus_refund_operation) {
    const operation = z.string().uuid().parse(r.metadata.glohaus_refund_operation);
    const intent = reference(r.payment_intent);
    if (!intent || r.currency !== "gbp") throw new Error("REFUND_MISMATCH");
    await worker("SELECT beauty.academy_refund_operation_result($1,$2,$3,$4,$5) AS result", [operation, intent, r.id, r.amount, r.status ?? "unknown"]);
    return;
  }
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
  if (action === "refund" && plan.operations?.length) {
    for (const operation of plan.operations) {
      if (operation.status === "succeeded") continue;
      await executeApprovedRefund(client, operation, {
        refund: recordRefund,
        recovery: async outcome => {
          await worker("SELECT beauty.academy_refund_recovery($1,$2,$3,$4) AS result", [operation.id, outcome.status, outcome.amount, outcome.reversalId]);
        },
      });
    }
    return;
  }
  if (!plan.receipts?.length) throw new AccessError("UNAVAILABLE", 409);
  if (action === "refund") {
    for (const r of plan.receipts) await refund(client, r.intent, r.amount);
    return;
  }
  // Approval is durable. Recheck under the locks used by complaints and
  // retain those locks through Stripe and the recorded transfer result.
  const released = await withPaymentWorker(async (db) => {
    plan = (await db.query<{ plan: Settlement }>(
      "SELECT beauty.academy_release_plan($1) AS plan", [id],
    )).rows[0].plan;
    if (!plan.destination || plan.amount <= 0 || !plan.receipts?.length)
      throw new AccessError("UNAVAILABLE", 409);
    const recipient = await client.accounts.retrieve(plan.destination);
    if (recipient.capabilities?.transfers !== "active" || recipient.country !== "GB")
      return false;
    for (const receipt of plan.receipts) {
      const intent = await client.paymentIntents.retrieve(receipt.intent, {
        expand: ["latest_charge"],
      });
      const charge = intent.latest_charge;
      if (!charge || typeof charge === "string" || charge.disputed ||
          charge.amount_refunded !== (receipt.refundedPence ?? 0) || !charge.paid || !charge.captured ||
          charge.currency !== "gbp" || charge.amount !== receipt.amount || charge.livemode) {
        await db.query("SELECT beauty.academy_review_payment($1)", [receipt.intent]);
        return false;
      }
    }
    const transfer = await client.transfers.create({
      amount: plan.amount, currency: "gbp", destination: plan.destination,
      transfer_group: "academy_" + id, metadata: { academy_booking: id },
    }, { idempotencyKey: "academy-transfer-" + id });
    if (transfer.livemode || transfer.currency !== "gbp" || transfer.reversed ||
        transfer.amount !== plan.amount || reference(transfer.destination) !== plan.destination)
      throw new Error("TRANSFER_MISMATCH");
    await db.query("SELECT beauty.academy_transfer_result($1,$2,$3,$4)", [
      id, transfer.id, reference(transfer.destination), transfer.amount,
    ]);
    return true;
  });
  if (!released) throw new AccessError("UNAVAILABLE", 409);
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
