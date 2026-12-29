import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ ready: vi.fn(), exchange: vi.fn(), store: vi.fn(), sync: vi.fn(), remove: vi.fn(), state: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "signed-fixture" }), delete: m.remove }) }));
vi.mock("@/lib/api-account", () => ({ withAccount: async (_role: unknown, work: (db: unknown, account: unknown) => unknown) => work({}, { authId: "owner", professionalId: "professional" }) }));
vi.mock("@/modules/business-tools/oauth", () => ({ configuration: () => ({ redirectUri: "https://www.glohaus.shop/api/v1/professional/connections/tiktok/callback", sandbox: true }), validateOAuthState: m.state, providerReady: m.ready, exchangeCode: m.exchange }));
vi.mock("@/modules/business-tools/repository", () => ({ storeConnection: m.store, syncProfessional: m.sync }));
import { GET } from "@/app/api/v1/professional/connections/[provider]/callback/route";
beforeEach(() => {
  vi.clearAllMocks(); m.state.mockReturnValue({ professionalId: "professional", authId: "owner", provider: "tiktok" });
  m.exchange.mockResolvedValue({ accessToken: "fixture", tiktokApp: "sandbox" });
  m.store.mockResolvedValue({ id: "existing-connection" }); m.sync.mockResolvedValue({ failed: 0 });
});
const request = () => new Request("https://www.glohaus.shop/api/v1/professional/connections/tiktok/callback?code=fixture&state=fixture");
it("rechecks TikTok eligibility before token exchange when sandbox access was removed during consent", async () => {
  m.ready.mockReturnValue(false);
  const r = await GET(request(), { params: Promise.resolve({ provider: "tiktok" }) });
  expect(m.ready).toHaveBeenCalledWith("tiktok", "professional");
  expect(m.exchange).not.toHaveBeenCalled(); expect(m.store).not.toHaveBeenCalled(); expect(m.sync).not.toHaveBeenCalled();
  expect(r.headers.get("location")).toContain("connection=error");
  expect(m.remove).toHaveBeenCalledWith({ name: "glohaus_connection_tiktok", path: "/api/v1/professional/connections" });
});
it("preserves the existing authorised sandbox reconnect store and import flow", async () => {
  m.ready.mockReturnValue(true);
  const r = await GET(request(), { params: Promise.resolve({ provider: "tiktok" }) });
  expect(m.exchange).toHaveBeenCalledOnce(); expect(m.store).toHaveBeenCalledOnce();
  expect(m.sync).toHaveBeenCalledWith("owner", "professional", "existing-connection");
  expect(r.headers.get("location")).toContain("connection=connected");
});
