import { expect, it, vi, beforeEach } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
const { withAccount, requireGate, load } = vi.hoisted(() => ({
  withAccount: vi.fn(),
  requireGate: vi.fn(),
  load: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount }));
vi.mock("@/modules/professional-business/repository", () => ({
  requireBusinessSuite: requireGate,
}));
vi.mock("@/modules/professional-business/analytics-repository", () => ({
  professionalAnalytics: load,
}));
import { GET } from "@/app/api/v1/professional/business/analytics/route";
import { analyticsFixture } from "./fixtures/professional-analytics-data";
beforeEach(() => {
  vi.clearAllMocks();
  withAccount.mockImplementation(async (role, work) => {
    expect(role).toBe("professional");
    return work({}, { professionalId: "verified-owner" });
  });
  load.mockResolvedValue(analyticsFixture());
});
it("rejects an unopened gate before reading private analytics", async () => {
  requireGate.mockImplementationOnce(() => {
    throw new AccessError("FORBIDDEN", 403);
  });
  const r = await GET(
    new Request(
      "https://www.glohaus.shop/api/v1/professional/business/analytics",
    ),
  );
  expect(r.status).toBe(403);
  expect(load).not.toHaveBeenCalled();
});
it("ignores client-supplied owner identifiers and never publicly caches reports", async () => {
  const r = await GET(
    new Request(
      "https://www.glohaus.shop/api/v1/professional/business/analytics?professionalId=other&from=2026-12-01&to=2026-12-14&format=csv&grain=weekly&metric=earnings",
    ),
  );
  expect(r.status).toBe(200);
  expect(load.mock.calls[0][1]).toBe("verified-owner");
  expect(requireGate).toHaveBeenCalledWith("verified-owner");
  expect(r.headers.get("Cache-Control")).toBe("private, no-store");
  const text = await r.text();
  expect(text).toContain("Visitor conversion");
  expect(text).toContain("Unavailable");
  expect(text).toContain("pence");
  expect(text).not.toContain("customer_id");
});
it.each([
  "from=2026-12-20&to=2026-12-01",
  "from=2020-01-01&to=2026-01-01",
  "from=0001-01-01&to=0001-01-02",
  "grain=invalid",
  "format=pdf",
])("rejects invalid query bounds/controls: %s", async (query) => {
  const r = await GET(
    new Request(
      "https://www.glohaus.shop/api/v1/professional/business/analytics?" +
        query,
    ),
  );
  expect(r.status).toBe(400);
  expect(withAccount).not.toHaveBeenCalled();
});
