import { beforeEach, expect, it, vi } from "vitest";
import { POST as manage } from "@/app/api/v1/admin/manage/route";
import { PUT as labels } from "@/app/api/v1/admin/labels/route";
import { POST as categories } from "@/app/api/v1/admin/categories/route";
import { POST as homepage } from "@/app/api/v1/admin/homepage-media/route";
import { POST as site } from "@/app/api/v1/admin/site-status/route";
import { POST as roles } from "@/app/api/v1/admin/owner/route";
import { POST as marketing } from "@/app/api/v1/admin/marketing/route";
import { POST as account } from "@/app/api/v1/admin/owner-account/route";
import { POST as bookingFee } from "@/app/api/v1/admin/booking-fee/route";
import { POST as shopFee } from "@/app/api/v1/admin/shop-fee/route";
import { POST as commission } from "@/app/api/v1/admin/professional-commission/route";
import { POST as appeal } from "@/app/api/v1/admin/refund-appeals/route";
import { AccessError } from "@/modules/accounts/domain";
import { defaultLabels } from "@/modules/platform/domain";
const mocks = vi.hoisted(() => ({ roles: ["owner", "admin"], configured: false, deleteUser: vi.fn(), invalidate: vi.fn(), denial: null as null | "UNAUTHENTICATED" | "MFA_REQUIRED", query: vi.fn(), stripe: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: (load: unknown) => load, revalidateTag: mocks.invalidate }));
vi.mock("@/lib/api-account", () => ({ withAccount: async (_: string, work: (db: object, account: object) => unknown) => {
  if (mocks.denial) throw new AccessError(mocks.denial, mocks.denial === "UNAUTHENTICATED" ? 401 : 403);
  if (!mocks.roles.includes("admin")) throw new AccessError("FORBIDDEN", 403);
  return work({ query: mocks.query }, { roles: mocks.roles });
} }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => mocks.configured ? { auth: { admin: { deleteUser: mocks.deleteUser } } } : null }));
vi.mock("@/modules/payments/stripe", () => ({ stripe: mocks.stripe }));
vi.mock("@/modules/payments/worker", () => ({ withPaymentWorker: vi.fn() }));
const id = "11111111-1111-4111-8111-111111111111";
const reason = "Isolated UI audit";
const cases = [
  { name: "user status", handler: manage, payload: { type: "user", id, status: "active", reason }, sql: "admin_set_user_status", owner: false },
  { name: "post moderation", handler: manage, payload: { type: "post", id, status: "hidden", reason }, sql: "admin_moderate_post", owner: false },
  { name: "review moderation", handler: manage, payload: { type: "review", id, status: "visible", reason }, sql: "admin_moderate_review", owner: false },
  { name: "report review", handler: manage, payload: { type: "report", id, status: "under_review", reason }, sql: "admin_resolve_safety_report", owner: false },
  { name: "verification and LIVE", handler: manage, payload: { type: "professionalTrust", id, verification: "verified", standing: "good", restrictedUntil: null, reason }, sql: "admin_set_professional_trust", owner: false },
  { name: "labels", handler: labels, payload: { labels: defaultLabels, reason }, sql: "admin_set_label", method: "PUT", owner: false },
  { name: "categories", handler: categories, payload: { id: null, name: "Nails", slug: "nails", active: true, sortOrder: 1, reason }, sql: "admin_upsert_category", owner: false },
  { name: "homepage imagery", handler: homepage, payload: { desktopHero: "https://glohaus.test/api/homepage-media?image=example", mobileHero: null, reason }, sql: "owner_set_homepage_media", owner: true },
  { name: "website status", handler: site, payload: { enabled: true, reason }, sql: "owner_set_public_site_enabled", owner: true },
  { name: "admin access", handler: roles, payload: { type: "role", userId: id, role: "admin", enabled: true, reason }, sql: "owner_set_privileged_role", owner: true },
  { name: "marketing preset", handler: marketing, payload: { type: "launch", preset: "discover_weekly" }, sql: "owner_launch_marketing_preset", owner: true },
  { name: "feature vote", handler: marketing, payload: { type: "feature", audience: "all", title: "Improve booking", description: "Make booking clearer for everyone." }, sql: "owner_create_feature_request", owner: true },
  { name: "account restriction", handler: account, payload: { action: "restrict", userId: id, restrictedUntil: "2026-11-10T12:00:00Z", reason }, sql: "owner_set_user_restriction", owner: true },
  { name: "hide account and content", handler: account, payload: { action: "hide", userId: id, reason }, sql: "owner_set_account_visibility", owner: true },
  { name: "restore account and content", handler: account, payload: { action: "show", userId: id, reason }, sql: "owner_set_account_visibility", owner: true },
  { name: "lift restriction", handler: account, payload: { action: "liftRestriction", userId: id, reason }, sql: "owner_set_user_restriction", owner: true },
  { name: "booking fee", handler: bookingFee, payload: { amountPence: 100, reason }, sql: "set_financial_fee_rule", owner: true },
  { name: "Shop fee", handler: shopFee, payload: { percentage: 10, fixedFeePence: 0, minimumFeePence: 0, maximumFeePence: null, reason }, sql: "set_financial_fee_rule", owner: true },
  { name: "professional commission", handler: commission, payload: { professionalId: id, percentage: null, expiresAt: null, reason }, sql: "owner_set_professional_commission_override", owner: true },
  { name: "refund appeal review", handler: appeal, payload: { appealId: id, approved: false, percentage: 0, reason }, sql: "resolve_refund_appeal", owner: false },
];
function request(item: typeof cases[number], payload: unknown = item.payload, origin = "https://glohaus.test") {
  return new Request("https://glohaus.test/api/v1/admin/audit", { method: item.method ?? "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(payload) });
}
beforeEach(() => {
  vi.clearAllMocks(); mocks.roles = ["owner", "admin"]; mocks.denial = null;
  mocks.configured = false;
  mocks.deleteUser.mockResolvedValue({ error: null });
  mocks.query.mockResolvedValue({ rows: [{ id, data: {}, resolution: { amountPence: 0, status: "rejected" } }] });
});
it("removes platform access even when provider cleanup is unavailable", async () => {
  mocks.query.mockResolvedValue({ rows: [{ data: { authId: "fictional-auth-id", authCleanupPending: true } }] });
  const item = cases.find(item => item.name === "account restriction")!;
  const response = await account(request(item, { action: "delete", userId: id, reason, confirmation: "DELETE" }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ deleted: true, authCleanupPending: true });
  expect(mocks.query).toHaveBeenCalledWith("SELECT beauty.owner_remove_account($1,$2) AS data", [id, reason]);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
it("requires explicit deletion confirmation on the server", async () => {
  const item = cases.find(item => item.name === "account restriction")!;
  expect((await account(request(item, { action: "delete", userId: id, reason }))).status).toBe(400);
  expect(mocks.query).not.toHaveBeenCalled();
});
it("saves only explicit verification badges through the protected audited routine", async () => {
  const item = cases.find(item => item.name === "verification and LIVE")!;
  expect((await manage(request(item, { ...item.payload, badges: { identity: true, business: true, professional: false } }))).status).toBe(200);
  expect(mocks.query).toHaveBeenCalledWith("SELECT beauty.admin_set_professional_trust($1,$2,$3,$4,$5,$6,$7,$8)", [id, "verified", "good", null, true, true, false, reason]);
});
it("rejects higher verification badges without identity approval before writing", async () => {
  const item = cases.find(item => item.name === "verification and LIVE")!;
  expect((await manage(request(item, { ...item.payload, badges: { identity: false, business: true, professional: false } }))).status).toBe(400);
  expect(mocks.query).not.toHaveBeenCalled();
});
it.each(["admin", "MFA_REQUIRED"])("protects configured deletion from %s before calling the provider", async mode => {
  mocks.configured = true;
  if (mode === "admin") mocks.roles = ["admin"]; else mocks.denial = "MFA_REQUIRED";
  const item = cases.find(item => item.name === "account restriction")!;
  expect((await account(request(item, { action: "delete", userId: id, reason, confirmation: "DELETE" }))).status).toBe(403);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
it.each([null, { status: 404 }])("finishes provider cleanup after platform removal (%j)", async error => {
  mocks.configured = true;
  mocks.query.mockResolvedValue({ rows: [{ data: { authId: "fictional-auth-id", authCleanupPending: true } }] });
  mocks.deleteUser.mockImplementation(async () => {
    expect(mocks.query).toHaveBeenCalledWith("SELECT beauty.owner_remove_account($1,$2) AS data", [id, reason]);
    return { error };
  });
  const item = cases.find(item => item.name === "account restriction")!;
  const response = await account(request(item, { action: "delete", userId: id, reason, confirmation: "DELETE" }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ deleted: true, authCleanupPending: false });
  expect(mocks.deleteUser).toHaveBeenCalledWith("fictional-auth-id");
  expect(mocks.query).toHaveBeenLastCalledWith("SELECT beauty.owner_finish_auth_cleanup($1)", [id]);
});
it.each(["response", "exception"])("retains durable cleanup status on provider %s failure", async mode => {
  mocks.configured = true;
  mocks.query.mockResolvedValue({ rows: [{ data: { authId: "fictional-auth-id", authCleanupPending: true } }] });
  if (mode === "exception") mocks.deleteUser.mockRejectedValue(Error("provider outage"));
  else mocks.deleteUser.mockResolvedValue({ error: { status: 500 } });
  const item = cases.find(item => item.name === "account restriction")!;
  const response = await account(request(item, { action: "delete", userId: id, reason, confirmation: "DELETE" }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ deleted: true, authCleanupPending: true });
  expect(mocks.query.mock.calls.some(([sql]) => sql.includes("owner_finish_auth_cleanup"))).toBe(false);
});
it.each(cases)("accepts the $name UI payload through its existing protected routine", async item => {
  if (item.name === "professional commission") {
    expect((await item.handler(request(item))).status).toBe(409);
    expect(mocks.query.mock.calls.some(([sql]) => sql.includes(item.sql))).toBe(false);
  } else {
    expect((await item.handler(request(item))).status).toBe(200);
    expect(mocks.query.mock.calls.some(([sql]) => sql.includes(item.sql))).toBe(true);
  }
  if(item.name === "categories") expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith("public-taxonomy-catalog", {expire:0});
  expect(mocks.stripe).not.toHaveBeenCalled();
});
it.each(cases)("rejects malformed $name payloads before writes", async item => {
  expect((await item.handler(request(item, {}))).status).toBe(400);
  expect(mocks.query).not.toHaveBeenCalled();
  expect(mocks.invalidate).not.toHaveBeenCalled();
});
it.each(cases)("blocks cross-origin $name changes", async item => {
  expect((await item.handler(request(item, item.payload, "https://untrusted.test"))).status).toBe(403);
  expect(mocks.query).not.toHaveBeenCalled();
  expect(mocks.invalidate).not.toHaveBeenCalled();
});
it.each(cases)("fails closed on expired verification for $name", async item => {
  mocks.denial = "MFA_REQUIRED";
  expect((await item.handler(request(item))).status).toBe(403);
  expect(mocks.query).not.toHaveBeenCalled();
  expect(mocks.invalidate).not.toHaveBeenCalled();
});
it.each(cases.filter(item => item.owner))("keeps $name Owner-only for a verified Admin", async item => {
  mocks.roles = ["admin"];
  expect((await item.handler(request(item))).status).toBe(403);
  // The existing role guard runs before setting the verified DB context.
  expect(mocks.query).not.toHaveBeenCalled();
});

it("makes unmapped legacy mutations Owner-only when delegation is enabled", async () => {
  vi.stubEnv("ADMIN_DELEGATION_ENABLED", "true");
  vi.stubEnv("ADMIN_SESSION_ENFORCEMENT_ENABLED", "true");
  vi.stubEnv("ADMIN_PERMISSION_COVERAGE_VERIFIED", "true");
  try {
    mocks.roles = ["admin"];
    const item = cases.find((x) => x.name === "user status")!;
    expect((await manage(request(item))).status).toBe(403);
    expect(mocks.query).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
it("checks the explicit content capability before executing a delegated moderation mutation", async () => {
  vi.stubEnv("ADMIN_DELEGATION_ENABLED", "true");
  vi.stubEnv("ADMIN_SESSION_ENFORCEMENT_ENABLED", "true");
  vi.stubEnv("ADMIN_PERMISSION_COVERAGE_VERIFIED", "true");
  try {
    mocks.roles = ["admin"];
    const item = cases.find((x) => x.name === "post moderation")!;
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("require_admin_permission"))
        throw { code: "42501", message: "FORBIDDEN" };
      return { rows: [] };
    });
    expect((await manage(request(item))).status).toBe(403);
    expect(mocks.query).toHaveBeenCalledWith(
      "SELECT beauty.require_admin_permission($1,$2,$3)",
      ["content.moderate", reason, true],
    );
    expect(
      mocks.query.mock.calls.some(([sql]) =>
        String(sql).includes("admin_moderate_post"),
      ),
    ).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});
