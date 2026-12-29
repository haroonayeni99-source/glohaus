import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
const stub = vi.hoisted(() => ({
  account: vi.fn(),
  read: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/page-access", () => ({ pageAccount: stub.account }));
vi.mock("@/lib/db", () => ({ withIdentity: stub.transaction }));
vi.mock("@/modules/professional-business/reports", () => ({
  businessReport: stub.read,
}));
vi.mock("@/components/branded-link", () => ({ default: "a" }));
vi.mock("@/components/access-message", () => ({
  AccessMessage: () => "Authentication required",
}));
import { BusinessReports } from "@/components/professional-business/report-view";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("PROFESSIONAL_BUSINESS_SUITE_ENABLED", "true");
  stub.account.mockResolvedValue({
    account: { authId: "real-account", professionalId: "own-professional" },
  });
  stub.transaction.mockImplementation(async (auth, work) => {
    expect(auth).toBe("real-account");
    return work({});
  });
  stub.read.mockRejectedValue(
    new Error("private database connection metadata"),
  );
});
afterEach(() => vi.unstubAllEnvs());
it("keeps unavailable finances honest and retryable without exposing query errors or fabricated balances", async () => {
  const html = renderToStaticMarkup(
    await BusinessReports({
      searchParams: Promise.resolve({ from: "2026-12-01", to: "2026-12-27" }),
      view: "finance",
    }),
  );
  expect(html).toContain("Your report could not be loaded");
  expect(html).toContain('role="alert"');
  expect(html).toContain(
    "/professional/business/finance?from=2026-12-01&amp;to=2026-12-27",
  );
  expect(html).toContain("/professional/wallet");
  expect(html).not.toContain("private database");
  expect(html).not.toContain("£0");
  expect(stub.read).toHaveBeenCalledWith(
    {},
    "own-professional",
    "2026-12-01",
    "2026-12-27",
  );
});
it("preserves authentication and invalid-period boundaries before reporting reads", async () => {
  stub.account.mockResolvedValueOnce({ error: "UNAUTHENTICATED" });
  expect(
    renderToStaticMarkup(
      await BusinessReports({ searchParams: Promise.resolve({}) }),
    ),
  ).toContain("Authentication required");
  expect(stub.read).not.toHaveBeenCalled();
  expect(
    renderToStaticMarkup(
      await BusinessReports({
        searchParams: Promise.resolve({ from: "invalid" }),
      }),
    ),
  ).toContain("Choose a valid period");
  expect(stub.read).not.toHaveBeenCalled();
});
it("returns retries to the same report view", async () => {
  for (const [view, path] of [
    ["all", "reports"],
    ["analytics", "analytics"],
  ] as const) {
    const html = renderToStaticMarkup(
      await BusinessReports({
        searchParams: Promise.resolve({ from: "2026-12-01", to: "2026-12-27" }),
        view,
      }),
    );
    expect(html).toContain(`/professional/business/${path}?from=`);
  }
});
