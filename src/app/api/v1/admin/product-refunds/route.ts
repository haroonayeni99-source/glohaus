import { z } from "zod";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { AccessError } from "@/modules/accounts/domain";
import { assertSameOrigin, json, smallJson } from "@/lib/http";
import { policyError } from "@/modules/policies/http";
import {
  refundDecision,
  type RefundDecision,
} from "@/modules/marketplace-payments/decision-refunds";
import { stripe } from "@/modules/payments/stripe";
import { withPaymentWorker } from "@/modules/payments/worker";
import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
const input = z
  .object({ orderId: z.uuid(), reason: z.string().trim().min(10).max(500) })
  .strict();
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (
      process.env.ADMIN_REFUND_AUTHORITY_ENABLED !== "true" ||
      !adminDelegationReady()
    )
      throw new AccessError("FORBIDDEN", 403);
    const parsed = input.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const p = parsed.data;
    const decision = await withAdminCapability(
      "refunds.authorise",
      p.reason,
      true,
      async (db) =>
        (
          await db.query<{ decision: RefundDecision }>(
            "SELECT beauty.admin_product_refund_with_authority($1,$2) AS decision",
            [p.orderId, p.reason],
          )
        ).rows[0].decision,
    );
    if (decision.status === "queued") {
      const refund = await refundDecision(stripe(), "product", decision);
      await withPaymentWorker(async (db) => {
        await db.query(
          "SELECT beauty.apply_product_order_refund_result($1,$2,$3,$4,$5)",
          [
            decision.id,
            refund.id,
            refund.amount,
            refund.status,
            typeof refund.payment_intent === "string"
              ? refund.payment_intent
              : refund.payment_intent?.id,
          ],
        );
        await db.query(
          "SELECT beauty.record_product_order_refund_finance($1)",
          [decision.id],
        );
      });
    }
    scheduleNotificationDelivery();
    return json({ saved: true });
  } catch (e) {
    if (e instanceof Error && e.message === "REFUND_RECONCILIATION_REQUIRED")
      return json({ error: { code: "REFUND_RECONCILIATION_REQUIRED" } }, 409);
    return policyError(e);
  }
}
