import { beforeEach, afterEach, expect, it, vi } from "vitest";
const { withAccount, load } = vi.hoisted(() => ({
  withAccount: vi.fn(),
  load: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount }));
vi.mock("@/modules/professional-business/analytics-repository", () => ({
  professionalAnalytics: load,
}));
import { GET } from "@/app/api/v1/professional/analytics-preview/route";
import { analyticsFixture } from "./fixtures/professional-analytics-data";
let roles = ["owner", "professional"];
beforeEach(() => {
  vi.clearAllMocks();
  roles = ["owner", "professional"];
  vi.stubEnv("PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED", "true");
  withAccount.mockImplementation(async (role, work) => {
    expect(role).toBe("professional");
    return work({}, { professionalId: "own-id", roles, status: "active" });
  });
  load.mockResolvedValue(analyticsFixture());
});
afterEach(() => vi.unstubAllEnvs());
it("rejects non-owners before reading any private records", async () => {
  roles = ["professional"];
  expect(
    (
      await GET(
        new Request(
          "https://www.glohaus.shop/api/v1/professional/analytics-preview",
        ),
      )
    ).status,
  ).toBe(403);
  expect(load).not.toHaveBeenCalled();
});
it("fails closed when the preview flag is disabled", async () => {
  vi.stubEnv("PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED", "false");
  expect(
    (
      await GET(
        new Request(
          "https://www.glohaus.shop/api/v1/professional/analytics-preview",
        ),
      )
    ).status,
  ).toBe(403);
  expect(load).not.toHaveBeenCalled();
});
it("uses only the authenticated owner's own professional ID and returns private reports", async () => {
  const r = await GET(
    new Request(
      "https://www.glohaus.shop/api/v1/professional/analytics-preview?professionalId=someone-else&format=csv&grain=monthly&metric=gross",
    ),
  );
  expect(r.status).toBe(200);
  expect(load.mock.calls[0][1]).toBe("own-id");
  expect(r.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await r.text()).toContain("Unavailable");
});
