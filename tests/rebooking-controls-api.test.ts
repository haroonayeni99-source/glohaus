import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
import { PUT as owner } from "@/app/api/v1/admin/rebooking-automation/route";
import { PUT as professional } from "@/app/api/v1/professional/rebooking-automation/route";
const state = vi.hoisted(() => ({ roles: ["admin"], query: vi.fn() }));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (
    role: string,
    work: (db: object, account: object) => unknown,
  ) => {
    if (!state.roles.includes(role)) throw new AccessError("FORBIDDEN", 403);
    return work({ query: state.query }, { roles: state.roles });
  },
}));
function request(data: unknown, origin = "https://glohaus.test") {
  return new Request("https://glohaus.test/api/control", {
    method: "PUT",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  state.roles = ["admin"];
  vi.stubEnv("ADMIN_ATTEMPT_AUDIT_ENABLED", "false");
  vi.stubEnv("REBOOKING_CONTROLS_ENABLED", "true");
  state.query.mockResolvedValue({ rows: [] });
});
afterEach(() => vi.unstubAllEnvs());
const change = {
  enabled: false,
  dailyCap: 25,
  monthlyCap: 100,
  reason: "Reviewed customer reminder safeguards",
};
it("keeps a verified admin out of Owner settings", async () => {
  expect((await owner(request(change))).status).toBe(403);
  expect(state.query).not.toHaveBeenCalled();
});
it("keeps configuration unavailable while its independent controls flag is off", async () => {
  vi.stubEnv("REBOOKING_CONTROLS_ENABLED", "false");
  expect((await owner(request(change))).status).toBe(404);
  expect(state.query).not.toHaveBeenCalled();
});
it("requires a meaningful Owner explanation and bounded caps before SQL", async () => {
  state.roles = ["owner", "admin"];
  for (const bad of [
    { ...change, reason: "ok" },
    { ...change, dailyCap: 501 },
    { ...change, monthlyCap: -1 },
  ])
    expect((await owner(request(bad))).status).toBe(400);
  expect(state.query).not.toHaveBeenCalled();
});
it("uses account-bound professional and service settings without accepting a target professional", async () => {
  state.roles = ["professional"];
  expect(
    (
      await professional(
        request({ action: "settings", paused: true, minimumDays: 28 }),
      )
    ).status,
  ).toBe(200);
  expect(state.query).toHaveBeenCalledWith(
    "SELECT beauty.set_my_rebooking_automation($1,$2)",
    [true, 28],
  );
  state.query.mockClear();
  expect(
    (
      await professional(
        request({
          action: "settings",
          paused: false,
          minimumDays: 28,
          professionalId: crypto.randomUUID(),
        }),
      )
    ).status,
  ).toBe(400);
  expect(state.query).not.toHaveBeenCalled();
});
it("rejects cross-origin changes", async () => {
  expect((await owner(request(change, "https://untrusted.test"))).status).toBe(
    403,
  );
  expect(state.query).not.toHaveBeenCalled();
});
