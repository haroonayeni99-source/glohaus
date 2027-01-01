import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { stripe } from "@/modules/payments/stripe";
import { withPaymentWorker } from "@/modules/payments/worker";

const schema = z
  .object({
    orderId: z.uuid(),
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

type Decision = {
  id: string;
  amountPence: number;
  paymentIntentId: string;
  status: string;
  attemptCount: number;
};

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = schema.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);

    const decision = await withAccount("professional", async (db) => {
      const result = await db.query<{ decision: Decision }>(
        "SELECT beauty.request_product_order_refund($1,$2) AS decision",
        [parsed.data.orderId, parsed.data.reason],
      );
      return result.rows[0].decision;
    });

    if (decision.amountPence > 0 && decision.status === "queued") {
      const refund = await stripe().refunds.create(
        {
          payment_intent: decision.paymentIntentId,
          amount: decision.amountPence,
          metadata: { product_order_refund_id: decision.id },
        },
        {
          idempotencyKey:
            decision.attemptCount > 1
              ? `glohaus-product-refund-${decision.id}-${decision.attemptCount}`
              : `glohaus-product-refund-${decision.id}`,
        },
      );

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
  } catch (error) {
    return apiError(error);
  }
}
