import { refundDecision } from "@/modules/marketplace-payments/decision-refunds";
import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { z } from "zod";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { withAdmin, withAdminCapability } from "@/modules/admin/repository";
import { stripe } from "@/modules/payments/stripe";
import { withPaymentWorker } from "@/modules/payments/worker";
import { assertSameOrigin, json, smallJson } from "@/lib/http";
import { policyError } from "@/modules/policies/http";
import { AccessError } from "@/modules/accounts/domain";

const schema = z
  .object({
    appealId: z.uuid(),
    approved: z.boolean(),
    percentage: z.number().int().min(0).max(100),
    reason: z.string().trim().min(5).max(500),
  })
  .strict();
type Resolution = {
  decisionId: string;
  amountPence: number;
  paymentIntentId: string;
  status: string;
};
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = schema.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const input = parsed.data;
    const authorityEnabled =
      process.env.ADMIN_REFUND_AUTHORITY_ENABLED === "true";
    if (authorityEnabled && !adminDelegationReady())
      throw new AccessError("UNAVAILABLE", 503);
    const resolve = async (
      db: import("@/modules/accounts/repository").SqlClient,
    ) =>
      (
        await db.query<{ resolution: Resolution }>(
          authorityEnabled
            ? "SELECT beauty.resolve_refund_appeal_with_authority($1,$2,$3,$4) AS resolution"
            : "SELECT beauty.resolve_refund_appeal($1,$2,$3,$4) AS resolution",
          [input.appealId, input.approved, input.percentage, input.reason],
        )
      ).rows[0].resolution;
    const resolution = authorityEnabled
      ? await withAdminCapability(
          "refunds.authorise",
          input.reason,
          true,
          resolve,
        )
      : await withAdmin(resolve);
    if (resolution.amountPence > 0 && resolution.status === "queued") {
      const refund = await refundDecision(stripe(), "service", {
        id: resolution.decisionId,
        amountPence: resolution.amountPence,
        paymentIntentId: resolution.paymentIntentId,
        status: resolution.status,
      });
      await withPaymentWorker(async (db) => {
        await db.query("SELECT beauty.apply_refund_result($1,$2,$3,$4,$5)", [
          resolution.decisionId,
          refund.id,
          refund.amount,
          refund.status,
          typeof refund.payment_intent === "string"
            ? refund.payment_intent
            : refund.payment_intent?.id,
        ]);
        await db.query("SELECT beauty.record_booking_refund_finance($1)", [
          resolution.decisionId,
        ]);
      });
    }
    scheduleNotificationDelivery();
    return json({ saved: true });
  } catch (error) {
    return policyError(error);
  }
}
