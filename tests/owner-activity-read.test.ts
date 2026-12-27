import { beforeEach, it, expect, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
const state = vi.hoisted(() => ({
  roles: ["owner", "admin"],
  denial: null as string | null,
  query: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (
    _role: unknown,
    work: (db: object, account: object) => unknown,
  ) => {
    if (state.denial)
      throw new AccessError(state.denial as "MFA_REQUIRED", 403);
    return work({ query: state.query }, { roles: state.roles });
  },
}));
import { GET } from "@/app/api/v1/admin/activity/route";
beforeEach(() => {
  vi.resetAllMocks();
  state.roles = ["owner", "admin"];
  state.denial = null;
  state.query.mockImplementation(async (sql: string) => {
    if (sql.includes("to_regprocedure")) return { rows: [{ ready: false }] };
    if (sql.includes("owner_staff_overview"))
      return {
        rows: [
          {
            data: {
              staff: [],
              audit: [
                {
                  id: "record",
                  actor_user_id: null,
                  actor_role: "owner",
                  action: "recorded.action",
                  target_type: "account",
                  target_id: "target",
                  reason: "Recorded reason",
                  created_at: "2026-12-27T00:00:00Z",
                  metadata: { token: "PRIVATE" },
                },
              ],
            },
          },
        ],
      };
    return { rows: [] };
  });
});
it("returns a truthful private legacy window without raw metadata or any writes", async () => {
  const r = await GET(
    new Request("https://glohaus.test/api/v1/admin/activity"),
  );
  expect(r.status).toBe(200);
  expect(r.headers.get("Cache-Control")).toBe("private, no-store");
  const data = await r.json();
  expect(data.completeHistory).toBe(false);
  expect(data.items).toHaveLength(1);
  expect(JSON.stringify(data)).not.toContain("PRIVATE");
  for (const [sql] of state.query.mock.calls)
    expect(String(sql)).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/);
});
it.each(["admin", "MFA_REQUIRED"])(
  "denies %s before loading protected records",
  async (mode) => {
    if (mode === "admin") state.roles = ["admin"];
    else state.denial = mode;
    expect(
      (await GET(new Request("https://glohaus.test/api/v1/admin/activity")))
        .status,
    ).toBe(403);
    expect(state.query).not.toHaveBeenCalled();
  },
);
it("rejects invalid filters instead of treating them as an empty history", async () => {
  expect(
    (
      await GET(
        new Request("https://glohaus.test/api/v1/admin/activity?actor=invalid"),
      )
    ).status,
  ).toBe(400);
  expect(state.query).not.toHaveBeenCalled();
});
