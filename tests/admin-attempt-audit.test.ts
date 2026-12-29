import { beforeAll, afterAll, beforeEach, it, expect, vi } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { AccessError } from "@/modules/accounts/domain";
const db = await createTestDatabase(),
  actor = crypto.randomUUID(),
  owner = crypto.randomUUID();
const state = vi.hoisted(() => ({ identity: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/identity", () => ({ getIdentity: state.identity }));
vi.mock("@/lib/db", () => ({ withIdentity: state.transaction }));
import {
  withAdministrativeAttempt,
  administrativeFailure,
} from "@/modules/admin-permissions/attempts";
async function as(
  who: string,
  sql: string,
  params: unknown[] = [],
  mfa = false,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return tx.query<{ data: unknown }>(sql, params);
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'admin','admin@example.test','Admin'),($2,'owner','owner@example.test','Owner')",
    [actor, owner],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'admin'),($2,'owner')",
    [actor, owner],
  );
});
afterAll(() => {
  vi.unstubAllEnvs();
  return db.close();
});
beforeEach(() => {
  vi.stubEnv("ADMIN_ATTEMPT_AUDIT_ENABLED", "true");
  state.identity.mockResolvedValue({ authId: "admin" });
  state.transaction.mockImplementation(
    async (who: string, work: (tx: unknown) => unknown) =>
      db.transaction(async (tx) => {
        await tx.exec("SET LOCAL ROLE beauty_app");
        await tx.query("SELECT set_config('app.auth_id',$1,true)", [who]);
        return work(tx);
      }),
  );
});
it("persists fixed-code audit after the business transaction rolls back, without logging payloads", async () => {
  const error = new AccessError("MFA_REQUIRED", 403);
  await expect(
    withAdministrativeAttempt("owner", async () => {
      await db.transaction(async (tx) => {
        await tx.query(
          "INSERT INTO beauty.support_requests(name,email,topic,message,rate_key) VALUES('ROLLBACK','private@example.test','Other','Private secret request must roll back',repeat('a',64))",
        );
        throw error;
      });
    }),
  ).rejects.toBe(error);
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.support_requests WHERE name='ROLLBACK'",
      )
    ).rows,
  ).toHaveLength(0);
  const rows = (
    await db.query<{ scope: string; error_code: string; actor_role: string }>(
      "SELECT scope,error_code,actor_role FROM beauty.admin_attempt_audit",
    )
  ).rows;
  expect(rows).toEqual([
    { scope: "owner", error_code: "mfa_required", actor_role: "admin" },
  ]);
  expect(JSON.stringify(rows)).not.toMatch(/private|secret/);
});
it("rate-limits by authenticated actor/scope and keeps records Owner-only and immutable", async () => {
  for (let n = 0; n < 8; n++)
    await as(
      "admin",
      "SELECT beauty.record_admin_attempt('applications.view','denied')",
    );
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.admin_attempt_audit WHERE scope='applications.view'",
      )
    ).rows,
  ).toHaveLength(5);
  await expect(
    as("admin", "SELECT * FROM beauty.admin_attempt_audit"),
  ).rejects.toThrow();
  await expect(
    as("admin", "SELECT beauty.owner_activity_page('{}')"),
  ).rejects.toThrow("FORBIDDEN");
  const result = await as(
    "owner",
    'SELECT beauty.owner_activity_page(\'{"action":"admin_attempt.mfa_required"}\') AS data',
    [],
    true,
  );
  expect(result.rows[0].data).toMatchObject({
    items: [
      {
        actorId: actor,
        actorRole: "admin",
        action: "admin_attempt.mfa_required",
        reason: "owner",
      },
    ],
  });
  const performance = await as(
    "owner",
    "SELECT beauty.owner_admin_performance($1) AS data",
    [JSON.stringify({ actor })],
    true,
  );
  expect(performance.rows[0].data).toMatchObject({
    workers: [{ id: actor, administrative_failures: 6, access_denials: 6 }],
  });
  await expect(
    as(
      "admin",
      "SELECT beauty.record_admin_attempt('raw private payload','SECRET')",
    ),
  ).rejects.toThrow("INVALID_REQUEST");
});
it("never replaces the original denial if reporting fails, and does nothing before release", async () => {
  state.transaction.mockRejectedValue(Error("Private reporting failure"));
  const original = new AccessError("FORBIDDEN", 403);
  await expect(
    withAdministrativeAttempt("owner", async () => {
      throw original;
    }),
  ).rejects.toBe(original);
  vi.stubEnv("ADMIN_ATTEMPT_AUDIT_ENABLED", "false");
  state.identity.mockClear();
  await expect(
    withAdministrativeAttempt("owner", async () => {
      throw original;
    }),
  ).rejects.toBe(original);
  expect(state.identity).not.toHaveBeenCalled();
  expect(administrativeFailure({ code: "42501", message: "SECRET" })).toBe(
    "denied",
  );
  expect(administrativeFailure(Error("SECRET"))).toBe("request_failed");
});
