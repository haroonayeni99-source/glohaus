import { beforeEach, afterEach, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({
  query: vi.fn(),
  account: vi.fn(),
  owner: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount: state.account }));
vi.mock("@/modules/admin/repository", () => ({ withOwner: state.owner }));
import { GET, POST, PATCH } from "@/app/api/v1/payment-complaints/route";
import { AccessError } from "@/modules/accounts/domain";
const id = "12121212-1212-4121-8121-121212121212";
const reason = "Delivery evidence requires an Owner investigation";
const request = (
  method: string,
  body: unknown,
  origin = "https://glohaus.test",
) =>
  new Request("https://glohaus.test/api/v1/payment-complaints", {
    method,
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("RESOLUTION_CENTRE_ENABLED", "true");
  vi.stubEnv("MARKETPLACE_COMPLAINT_HOLDS_ENABLED", "true");
  state.account.mockImplementation(
    async (_role: unknown, work: (db: unknown) => unknown) =>
      work({ query: state.query }),
  );
  state.owner.mockImplementation(async (work: (db: unknown) => unknown) =>
    work({ query: state.query }),
  );
  state.query.mockResolvedValue({
    rows: [{ data: { id, status: "under_review" } }],
  });
});
afterEach(() => vi.unstubAllEnvs());
it("binds intake through the authenticated account and rejects supplied identity/financial metadata", async () => {
  expect(
    (
      await POST(
        request("POST", {
          kind: "order",
          originalId: id,
          reason,
          customerId: id,
          holdPence: 9999,
        }),
      )
    ).status,
  ).toBe(400);
  expect(state.account).not.toHaveBeenCalled();
  expect(
    (await POST(request("POST", { kind: "order", originalId: id, reason })))
      .status,
  ).toBe(200);
  expect(state.query).toHaveBeenCalledWith(
    "SELECT beauty.open_my_payment_complaint($1,$2,$3) AS data",
    ["order", id, reason],
  );
});
it("requires the Owner boundary for global reads and reasoned release", async () => {
  expect(
    (
      await GET(
        new Request("https://glohaus.test/api/v1/payment-complaints?owner=1"),
      )
    ).status,
  ).toBe(200);
  expect(state.owner).toHaveBeenCalledTimes(1);
  expect(state.account).not.toHaveBeenCalled();
  state.owner.mockRejectedValue(new AccessError("FORBIDDEN", 403));
  expect((await PATCH(request("PATCH", { id, reason }))).status).toBe(403);
  expect(state.query).toHaveBeenCalledTimes(1);
});
it("fails closed on release flags and cross-origin writes without touching account or database", async () => {
  expect(
    (
      await POST(
        request(
          "POST",
          { kind: "order", originalId: id, reason },
          "https://other.test",
        ),
      )
    ).status,
  ).toBe(403);
  vi.stubEnv("MARKETPLACE_COMPLAINT_HOLDS_ENABLED", "false");
  expect(
    (await POST(request("POST", { kind: "order", originalId: id, reason })))
      .status,
  ).toBe(404);
  expect((await PATCH(request("PATCH", { id, reason }))).status).toBe(404);
  expect(state.account).not.toHaveBeenCalled();
  expect(state.owner).not.toHaveBeenCalled();
  expect(state.query).not.toHaveBeenCalled();
});
it("preserves the resolved replay status so the client cannot claim a new hold", async () => {
  state.query.mockResolvedValue({
    rows: [{ data: { id, status: "released" } }],
  });
  const result = await POST(
    request("POST", { kind: "order", originalId: id, reason }),
  );
  expect(await result.json()).toEqual({ id, status: "released" });
});
