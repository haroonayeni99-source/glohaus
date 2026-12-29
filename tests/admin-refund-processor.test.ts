import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
const state = vi.hoisted(() => ({
  query: vi.fn(),
  worker: vi.fn(),
  refund: vi.fn(),
  deny: false,
}));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (
    _role: unknown,
    work: (db: unknown, account: unknown) => unknown,
  ) => {
    if (state.deny) throw new AccessError("MFA_REQUIRED", 403);
    return work({ query: state.query }, { roles: ["admin"] });
  },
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
import { POST } from "@/app/api/v1/admin/refund-appeals/route";
const id = "12121212-1212-4121-8121-121212121212",
  reason = "Reviewed refund evidence and eligibility";
const request = () =>
  new Request("https://glohaus.test/api/v1/admin/refund-appeals", {
    method: "POST",
    headers: {
      origin: "https://glohaus.test",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      appealId: id,
      approved: true,
      percentage: 100,
      reason,
    }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  state.deny = false;
  for (const name of [
    "ADMIN_REFUND_AUTHORITY_ENABLED",
    "ADMIN_DELEGATION_ENABLED",
    "ADMIN_SESSION_ENFORCEMENT_ENABLED",
    "ADMIN_PERMISSION_COVERAGE_VERIFIED",
  ])
    vi.stubEnv(name, "true");
  state.query.mockResolvedValue({
    rows: [
      {
        resolution: {
          decisionId: id,
          amountPence: 4000,
          paymentIntentId: "pi_fixture",
          status: "queued",
        },
      },
    ],
  });
  state.worker.mockResolvedValue({ rows: [] });
  state.refund.mockResolvedValue({
    id: "re_fixture",
    payment_intent: "pi_fixture",
    amount: 4000,
    currency: "gbp",
    status: "pending",
    metadata: { refund_decision_id: id },
  });
});
afterEach(() => vi.unstubAllEnvs());
it("uses permission, canonical authority and the existing validated Stripe idempotency/ledger flow in order", async () => {
  expect((await POST(request())).status).toBe(200);
  expect(state.query).toHaveBeenNthCalledWith(
    2,
    "SELECT beauty.require_admin_permission($1,$2,$3)",
    ["refunds.authorise", reason, true],
  );
  expect(state.query).toHaveBeenLastCalledWith(
    "SELECT beauty.resolve_refund_appeal_with_authority($1,$2,$3,$4) AS resolution",
    [id, true, 100, reason],
  );
  expect(state.refund).toHaveBeenCalledWith(
    {
      payment_intent: "pi_fixture",
      amount: 4000,
      metadata: { refund_decision_id: id },
    },
    { idempotencyKey: "glohaus-refund-" + id },
  );
  expect(state.worker).toHaveBeenNthCalledWith(
    1,
    "SELECT beauty.apply_refund_result($1,$2,$3,$4,$5)",
    [id, "re_fixture", 4000, "pending", "pi_fixture"],
  );
  expect(state.worker).toHaveBeenNthCalledWith(
    2,
    "SELECT beauty.record_booking_refund_finance($1)",
    [id],
  );
});
it("never calls the processor when budget escalates, authentication fails or release prerequisites are incomplete", async () => {
  state.query.mockImplementation(async (sql: string) => {
    if (sql.includes("resolve_refund_appeal_with_authority"))
      throw Error("OWNER_REFUND_APPROVAL_REQUIRED");
    return { rows: [] };
  });
  expect((await POST(request())).status).toBe(409);
  expect(state.refund).not.toHaveBeenCalled();
  state.deny = true;
  expect((await POST(request())).status).toBe(403);
  expect(state.refund).not.toHaveBeenCalled();
  state.deny = false;
  vi.stubEnv("ADMIN_PERMISSION_COVERAGE_VERIFIED", "false");
  expect((await POST(request())).status).toBe(503);
  expect(state.refund).not.toHaveBeenCalled();
});
it("rejects mismatched provider data before applying a result or ledger entry", async () => {
  state.refund.mockResolvedValue({
    id: "re_fixture",
    payment_intent: "pi_wrong",
    amount: 4000,
    currency: "gbp",
    status: "succeeded",
    metadata: { refund_decision_id: id },
  });
  expect((await POST(request())).status).toBe(503);
  expect(state.worker).not.toHaveBeenCalled();
});
it("does not resubmit already pending or succeeded processor decisions", async () => {
  state.query.mockResolvedValue({
    rows: [
      {
        resolution: {
          decisionId: id,
          amountPence: 4000,
          paymentIntentId: "pi_fixture",
          status: "pending",
          replayed: true,
        },
      },
    ],
  });
  expect((await POST(request())).status).toBe(200);
  expect(state.refund).not.toHaveBeenCalled();
  expect(state.worker).not.toHaveBeenCalled();
});
