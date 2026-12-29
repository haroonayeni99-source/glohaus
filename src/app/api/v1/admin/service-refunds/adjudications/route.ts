import { z } from "zod";
import { withOwner } from "@/modules/admin/repository";
import { withPaymentWorker } from "@/modules/payments/worker";
import { stripe } from "@/modules/payments/stripe";
import { apiError, assertSameOrigin, smallJson, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  executeOwnerServiceRefund,
  type OwnerServiceRefundPlan,
} from "@/modules/marketplace-payments/owner-service-refunds";
const input = z
  .object({
    requestId: z.uuid(),
    bookingId: z.uuid(),
    caseId: z.uuid(),
    amountPence: z.number().int().positive(),
    reason: z.string().trim().min(10).max(500),
  })
  .strict();
export async function POST(request: Request) {
  try {
    if (
      process.env.OWNER_ADJUDICATED_SERVICE_REFUNDS_ENABLED !== "true" ||
      process.env.ADMIN_REFUND_AUTHORITY_ENABLED !== "true"
    )
      throw new AccessError("UNAVAILABLE", 404);
    assertSameOrigin(request);
    const parsed = input.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const p = parsed.data;
    const plan = await withOwner(
      async (db) =>
        (
          await db.query<{ data: OwnerServiceRefundPlan }>(
            "SELECT beauty.owner_adjudicate_service_refund($1,$2,$3,$4,$5) AS data",
            [p.requestId, p.bookingId, p.caseId, p.amountPence, p.reason],
          )
        ).rows[0].data,
    );
    const refund = await executeOwnerServiceRefund(stripe(), plan);
    if (refund)
      await withPaymentWorker(async (db) => {
        await db.query(
          "SELECT beauty.record_owner_service_refund($1,$2,$3,$4,$5)",
          [
            plan.id,
            refund.id,
            typeof refund.payment_intent === "string"
              ? refund.payment_intent
              : refund.payment_intent?.id,
            refund.amount,
            refund.status,
          ],
        );
      });
    return json({ saved: true, status: refund?.status ?? plan.status });
  } catch (e) {
    return apiError(e);
  }
}
