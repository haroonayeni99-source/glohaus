import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
const stub = vi.hoisted(() => ({
  account: vi.fn(),
  owner: vi.fn(),
  query: vi.fn(),
  queue: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount: stub.account }));
vi.mock("@/modules/admin/repository", () => ({ withOwner: stub.owner }));
vi.mock("@/modules/notifications/schedule", () => ({
  scheduleNotificationDelivery: stub.queue,
}));
import { POST } from "@/app/api/v1/academy/reviews/route";
const id = "0b51feb5-c404-495f-93eb-782bc4c2ead2";
const body = {
  action: "reportReview",
  review_id: id,
  reason: "This review contains identifying private information.",
};
const request = (input: unknown, origin = "https://www.glohaus.shop") =>
  new Request("https://www.glohaus.shop/api/v1/academy/reviews", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ACADEMY_LEARNER_REVIEWS_ENABLED", "true");
  stub.account.mockImplementation(async (role, work) => {
    expect(role).toBeUndefined();
    return work({ query: stub.query });
  });
  stub.owner.mockImplementation(async (work) => work({ query: stub.query }));
});
afterEach(() => vi.unstubAllEnvs());
it("requires same origin and release gate before invoking account or SQL", async () => {
  expect((await POST(request(body, "https://untrusted.example"))).status).toBe(
    403,
  );
  vi.stubEnv("ACADEMY_LEARNER_REVIEWS_ENABLED", "false");
  expect((await POST(request(body))).status).toBe(403);
  expect(stub.account).not.toHaveBeenCalled();
});
it("uses account-bound report SQL and returns no private identifiers or account payload", async () => {
  const response = await POST(request(body));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ saved: true });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(stub.query).toHaveBeenCalledWith(
    "SELECT beauty.report_academy_review($1,$2)",
    [id, body.reason],
  );
  expect(stub.owner).not.toHaveBeenCalled();
  expect(stub.queue).toHaveBeenCalledTimes(1);
  expect((await POST(request({ ...body, reporter_id: id }))).status).toBe(400);
});
it("preserves unauthenticated denial, support rate limits and separate Owner moderation", async () => {
  stub.account.mockRejectedValueOnce(new AccessError("UNAUTHENTICATED", 401));
  expect((await POST(request(body))).status).toBe(401);
  expect(stub.queue).not.toHaveBeenCalled();
  stub.query.mockRejectedValueOnce(new Error("SUPPORT_RATE_LIMIT"));
  expect((await POST(request(body))).status).toBe(429);
  expect(stub.queue).not.toHaveBeenCalled();
  expect(
    (
      await POST(
        request({
          action: "moderateReview",
          booking_id: id,
          status: "hidden",
          reason: "Privacy complaint reviewed",
        }),
      )
    ).status,
  ).toBe(200);
  expect(stub.owner).toHaveBeenCalledTimes(1);
});
