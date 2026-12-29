import { beforeEach, afterEach, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  query: vi.fn(),
  guard: vi.fn(),
  worker: vi.fn(),
  refund: vi.fn(),
}));
vi.mock("@/modules/admin/repository", () => ({
  withAdminCapability: state.guard,
}));
vi.mock("@/modules/payments/stripe", () => ({
  stripe: () => ({ refunds: { create: state.refund } }),
}));
vi.mock("@/modules/payments/worker", () => ({
  withPaymentWorker: async (work: (db: unknown) => unknown) =>
    work({ query: state.worker }),
}));
vi.mock("@/modules/notifications/schedule", () => ({
  scheduleNotificationDelivery: () => {},
}));
import { POST } from "@/app/api/v1/admin/product-refunds/route";
const id = "12121212-1212-4121-8121-121212121212",
  reason = "Reviewed order cancellation and refund eligibility";
const request = () =>
  new Request("https://glohaus.test/api/v1/admin/product-refunds", {
    method: "POST",
    headers: {
      origin: "https://glohaus.test",
      "content-type": "application/json",
    },
    body: JSON.stringify({ orderId: id, reason }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  for (const k of [
    "ADMIN_REFUND_AUTHORITY_ENABLED",
    "ADMIN_DELEGATION_ENABLED",
    "ADMIN_SESSION_ENFORCEMENT_ENABLED",
    "ADMIN_PERMISSION_COVERAGE_VERIFIED",
  ])
    vi.stubEnv(k, "true");
  state.guard.mockImplementation(
    async (
      _c: unknown,
      _r: unknown,
      _m: unknown,
      work: (db: unknown) => unknown,
    ) => work({ query: state.query }),
  );
  state.query.mockResolvedValue({
    rows: [
      {
        decision: {
          id,
          amountPence: 4000,
          paymentIntentId: "pi_product_fixture",
          status: "queued",
        },
      },
    ],
  });
  state.worker.mockResolvedValue({ rows: [] });
  state.refund.mockResolvedValue({
    id: "re_fixture",
    amount: 4000,
    payment_intent: "pi_product_fixture",
    status: "pending",
    currency: "gbp",
    metadata: { product_order_refund_id: id },
  });
});
afterEach(() => vi.unstubAllEnvs());
it("connects original-order authority to validated Stripe results and the product ledger", async () => {
  expect((await POST(request())).status).toBe(200);
  expect(state.guard).toHaveBeenCalledWith(
    "refunds.authorise",
    reason,
    true,
    expect.any(Function),
  );
  expect(state.query).toHaveBeenCalledWith(
    "SELECT beauty.admin_product_refund_with_authority($1,$2) AS decision",
    [id, reason],
  );
  expect(state.refund).toHaveBeenCalledWith(
    {
      payment_intent: "pi_product_fixture",
      amount: 4000,
      metadata: { product_order_refund_id: id },
    },
    { idempotencyKey: "glohaus-product-refund-" + id },
  );
  expect(state.worker).toHaveBeenNthCalledWith(
    1,
    "SELECT beauty.apply_product_order_refund_result($1,$2,$3,$4,$5)",
    [id, "re_fixture", 4000, "pending", "pi_product_fixture"],
  );
  expect(state.worker).toHaveBeenNthCalledWith(
    2,
    "SELECT beauty.record_product_order_refund_finance($1)",
    [id],
  );
});
it("never reaches the processor on authority escalation or an unready release", async () => {
  state.query.mockRejectedValue(Error("OWNER_REFUND_APPROVAL_REQUIRED"));
  expect((await POST(request())).status).toBe(409);
  expect(state.refund).not.toHaveBeenCalled();
  vi.stubEnv("ADMIN_PERMISSION_COVERAGE_VERIFIED", "false");
  expect((await POST(request())).status).toBe(403);
  expect(state.refund).not.toHaveBeenCalled();
});
it("rejects mismatched provider data and never resubmits a pending decision", async () => {
  state.refund.mockResolvedValue({
    id: "re_bad",
    amount: 4000,
    payment_intent: "pi_wrong",
    status: "succeeded",
    currency: "gbp",
    metadata: { product_order_refund_id: id },
  });
  expect((await POST(request())).status).toBe(503);
  expect(state.worker).not.toHaveBeenCalled();
  state.refund.mockClear();
  state.query.mockResolvedValue({
    rows: [
      {
        decision: {
          id,
          amountPence: 4000,
          paymentIntentId: "pi_product_fixture",
          status: "pending",
        },
      },
    ],
  });
  expect((await POST(request())).status).toBe(200);
  expect(state.refund).not.toHaveBeenCalled();
});

it("does not call Stripe when an old queued operation requires reconciliation", async () => {
  state.query.mockRejectedValue(Error("REFUND_RECONCILIATION_REQUIRED"));
  const response = await POST(request());
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({
    error: { code: "REFUND_RECONCILIATION_REQUIRED" },
  });
  expect(state.refund).not.toHaveBeenCalled();
  expect(state.worker).not.toHaveBeenCalled();
});
