import { beforeEach, it, expect, vi } from "vitest";
const { account, query } = vi.hoisted(() => ({
  account: vi.fn(),
  query: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount: account }));
import { POST } from "@/app/api/v1/account/legal-acceptance/route";
function req(x: unknown, origin = "https://www.glohaus.shop") {
  return new Request(
    "https://www.glohaus.shop/api/v1/account/legal-acceptance",
    {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify(x),
    },
  );
}
beforeEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  account.mockImplementation(async (_role, work) =>
    work({ query }, { id: "verified-user" }),
  );
  query.mockResolvedValue({ rows: [] });
});
it("keeps acceptance disabled before final legal release without touching account data", async () => {
  const r = await POST(req({}));
  expect(r.status).toBe(503);
  expect(account).not.toHaveBeenCalled();
});
it("binds account, time and version on the server and requires professional authority", async () => {
  vi.stubEnv("LEGAL_ACCEPTANCE_ENABLED", "true");
  const r = await POST(
    req({
      document: "professional-terms",
      version: "2026-12-18",
      accepted: true,
      adultConfirmed: true,
    }),
  );
  expect(r.status).toBe(200);
  expect(account.mock.calls[0][0]).toBe("professional");
  expect(query.mock.calls[0][1]).toEqual([
    "verified-user",
    "professional-terms",
    "2026-12-18",
    true,
  ]);
  expect(r.headers.get("Cache-Control")).toBe("private, no-store");
});
it.each([
  { document: "terms", version: "2026-12-18", accepted: true, userId: "other" },
  { document: "terms", version: "old", accepted: true },
  { document: "professional-terms", version: "2026-12-18", accepted: true },
  { document: "terms", version: "2026-12-18", accepted: false },
])(
  "rejects forged scope/version or absent affirmative agreement",
  async (x) => {
    vi.stubEnv("LEGAL_ACCEPTANCE_ENABLED", "true");
    expect((await POST(req(x))).status).toBe(400);
    expect(account).not.toHaveBeenCalled();
  },
);
it("rejects cross-origin writes", async () => {
  vi.stubEnv("LEGAL_ACCEPTANCE_ENABLED", "true");
  expect((await POST(req({}, "https://untrusted.example"))).status).toBe(403);
  expect(account).not.toHaveBeenCalled();
});
