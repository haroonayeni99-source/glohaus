import { beforeEach, afterEach, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  owner: vi.fn(),
  query: vi.fn(),
  worker: vi.fn(),
  create: vi.fn(),
  retrieve: vi.fn(),
}));
vi.mock("@/modules/admin/repository", () => ({ withOwner: state.owner }));
vi.mock("@/modules/payments/worker", () => ({
  withPaymentWorker: async (work: (db: unknown) => unknown) =>
    work({ query: state.worker }),
}));
vi.mock("@/modules/payments/stripe", () => ({
  stripe: () => ({
    refunds: { create: state.create, retrieve: state.retrieve },
  }),
}));
import { POST as product } from "@/app/api/v1/admin/product-refunds/adjudications/route";
import { POST as service } from "@/app/api/v1/admin/service-refunds/adjudications/route";
import { AccessError } from "@/modules/accounts/domain";
const id = "11111111-1111-4111-8111-111111111111",
  source = "22222222-2222-4222-8222-222222222222",
  evidence = "33333333-3333-4333-8333-333333333333";
const plan = {
  id,
  intent: "pi_original",
  amount: 1000,
  approvedAt: new Date().toISOString(),
  status: "queued",
};
const req = (kind: string, extra: object = {}) =>
  new Request(
    `https://glohaus.test/api/v1/admin/${kind}-refunds/adjudications`,
    {
      method: "POST",
      headers: {
        origin: "https://glohaus.test",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        requestId: id,
        [kind === "product" ? "orderId" : "bookingId"]: source,
        caseId: evidence,
        amountPence: 1000,
        reason:
          "Reviewed the actual evidence and authorised this precise remedy",
        ...extra,
      }),
    },
  );
beforeEach(() => {
  vi.clearAllMocks();
  for (const name of [
    "ADMIN_REFUND_AUTHORITY_ENABLED",
    "OWNER_ADJUDICATED_PRODUCT_REFUNDS_ENABLED",
    "OWNER_ADJUDICATED_SERVICE_REFUNDS_ENABLED",
  ])
    vi.stubEnv(name, "true");
  state.owner.mockImplementation(async (work: (db: unknown) => unknown) =>
    work({ query: state.query }),
  );
  state.query.mockResolvedValue({ rows: [{ data: plan }] });
  state.worker.mockResolvedValue({ rows: [] });
  state.create.mockImplementation(async (input) => ({
    id: "re_fixture",
    payment_intent: input.payment_intent,
    amount: input.amount,
    currency: "gbp",
    metadata: input.metadata,
    status: "pending",
  }));
});
afterEach(() => vi.unstubAllEnvs());
for (const [kind, post] of [
  ["product", product],
  ["service", service],
] as const) {
  it(`${kind} connects the authenticated Owner decision to the source-specific provider and ledger`, async () => {
    expect((await post(req(kind))).status).toBe(200);
    expect(state.owner).toHaveBeenCalledOnce();
    expect(state.create).toHaveBeenCalledWith(
      {
        payment_intent: "pi_original",
        amount: 1000,
        metadata: { [`owner_${kind}_refund_id`]: id },
      },
      { idempotencyKey: `glohaus-owner-${kind}-refund-${id}` },
    );
    expect(state.worker).toHaveBeenCalledWith(
      `SELECT beauty.record_owner_${kind}_refund($1,$2,$3,$4,$5)`,
      [id, "re_fixture", "pi_original", 1000, "pending"],
    );
  });
  it(`${kind} rejects body authority forgery and non-Owner access before money`, async () => {
    expect((await post(req(kind, { owner: true }))).status).toBe(400);
    state.owner.mockRejectedValue(new AccessError("FORBIDDEN", 403));
    expect((await post(req(kind))).status).toBe(403);
    expect(state.create).not.toHaveBeenCalled();
    expect(state.worker).not.toHaveBeenCalled();
  });
  it(`${kind} reconciles pending provider results without another refund and rejects mismatch`, async () => {
    state.query.mockResolvedValue({
      rows: [
        { data: { ...plan, status: "pending", stripeRefundId: "re_fixture" } },
      ],
    });
    state.retrieve.mockResolvedValue({
      id: "re_fixture",
      payment_intent: "pi_original",
      amount: 1000,
      currency: "gbp",
      metadata: { [`owner_${kind}_refund_id`]: id },
      status: "succeeded",
    });
    expect((await post(req(kind))).status).toBe(200);
    expect(state.create).not.toHaveBeenCalled();
    state.worker.mockClear();
    state.retrieve.mockResolvedValue({
      id: "re_fixture",
      payment_intent: "pi_forged",
      amount: 1000,
      currency: "gbp",
      metadata: { [`owner_${kind}_refund_id`]: id },
      status: "succeeded",
    });
    expect((await post(req(kind))).status).toBe(503);
    expect(state.worker).not.toHaveBeenCalled();
  });
  it(`${kind} remains closed with its activation flag OFF`, async () => {
    vi.stubEnv(
      `OWNER_ADJUDICATED_${kind.toUpperCase()}_REFUNDS_ENABLED`,
      "false",
    );
    expect((await post(req(kind))).status).toBe(404);
    expect(state.owner).not.toHaveBeenCalled();
    expect(state.create).not.toHaveBeenCalled();
  });
}
