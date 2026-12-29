import { it, expect, vi } from "vitest";
import type Stripe from "stripe";
import { executeOwnerProductRefund } from "@/modules/marketplace-payments/owner-product-refunds";
const plan = {
  id: "11111111-1111-4111-8111-111111111111",
  intent: "pi_original",
  amount: 1000,
  approvedAt: new Date().toISOString(),
  status: "queued",
};
const refund = {
  id: "re_fixture",
  payment_intent: plan.intent,
  amount: 1000,
  currency: "gbp",
  metadata: { owner_product_refund_id: plan.id },
  status: "pending",
};
it("uses distinct product metadata and durable provider identity without transfer recovery", async () => {
  const create = vi.fn().mockResolvedValue(refund);
  const client = { refunds: { create } } as unknown as Stripe;
  expect(await executeOwnerProductRefund(client, plan)).toEqual(refund);
  expect(create).toHaveBeenCalledWith(
    {
      payment_intent: plan.intent,
      amount: 1000,
      metadata: { owner_product_refund_id: plan.id },
    },
    { idempotencyKey: `glohaus-owner-product-refund-${plan.id}` },
  );
});
it("retrieves pending provider results instead of issuing another refund", async () => {
  const create = vi.fn(),
    retrieve = vi.fn().mockResolvedValue({ ...refund, status: "succeeded" });
  expect(
    (
      await executeOwnerProductRefund(
        { refunds: { create, retrieve } } as unknown as Stripe,
        { ...plan, status: "pending", stripeRefundId: refund.id },
      )
    )?.status,
  ).toBe("succeeded");
  expect(create).not.toHaveBeenCalled();
  expect(retrieve).toHaveBeenCalledWith(refund.id);
});
it("rejects mismatched original/metadata and stops expired provider requests", async () => {
  const create = vi
    .fn()
    .mockResolvedValue({
      ...refund,
      metadata: { glohaus_refund_operation: plan.id },
    });
  await expect(
    executeOwnerProductRefund(
      { refunds: { create } } as unknown as Stripe,
      plan,
    ),
  ).rejects.toThrow("REFUND_MISMATCH");
  create.mockClear();
  await expect(
    executeOwnerProductRefund({ refunds: { create } } as unknown as Stripe, {
      ...plan,
      approvedAt: new Date(Date.now() - 24 * 3600000).toISOString(),
    }),
  ).rejects.toThrow("REFUND_RECONCILIATION_REQUIRED");
  expect(create).not.toHaveBeenCalled();
});
