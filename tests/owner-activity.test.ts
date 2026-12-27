import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import {
  safeState,
  activityWorkload,
  type ActivityPage,
} from "@/modules/owner-activity/domain";
const db = await createTestDatabase(),
  owner = crypto.randomUUID(),
  admin = crypto.randomUUID();
async function read(who: string, filter: unknown, mfa = true) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return (
      await tx.query<{ data: ActivityPage }>(
        "SELECT beauty.owner_activity_page($1::jsonb) AS data",
        [JSON.stringify(filter)],
      )
    ).rows[0].data;
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,'admin','admin@example.test','Reviewer')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'admin')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.admin_audit_logs(actor_reference,actor_user_id,actor_role,action,target_user_id,target_type,target_id,reason,created_at) SELECT 'fixture',$1,'admin','fixture.review',$2,'professional',$2,'Reviewed fixture evidence',now()-interval '1 minute' FROM generate_series(1,105)",
    [admin, owner],
  );
});
afterAll(() => db.close());
it("requires real Owner role and MFA and pages tied timestamps without losing older records", async () => {
  await expect(read("admin", {})).rejects.toThrow("FORBIDDEN");
  await expect(read("owner", {}, false)).rejects.toThrow("FORBIDDEN");
  const first = await read("owner", {});
  expect(first.items).toHaveLength(100);
  expect(first.hasMore).toBe(true);
  const second = await read("owner", first.next);
  expect(second.items).toHaveLength(5);
  expect(second.hasMore).toBe(false);
  expect(new Set([...first.items, ...second.items].map((x) => x.id)).size).toBe(
    105,
  );
  expect((await read("owner", { q: "Reviewer" })).items).toHaveLength(100);
  expect((await read("owner", { action: "not.present" })).items).toHaveLength(
    0,
  );
});
it("redacts unapproved state keys and distinguishes refund authorisation from executed refunds", () => {
  expect(
    safeState({
      status: "approved",
      access_token: "SECRET",
      bank_account: "SECRET",
      permissions: ["applications.view"],
    }),
  ).toEqual({ status: "approved", permissions: ["applications.view"] });
  const base = {
    id: "one",
    source: "application",
    actorId: admin,
    actorName: "Reviewer",
    actorRole: "admin",
    targetType: "application",
    targetId: owner,
    reason: "Evidence reviewed",
    at: "2026-12-27T00:00:00Z",
    amountPence: null,
    previous: null,
    updated: null,
  };
  expect(
    activityWorkload([
      { ...base, action: "application.approved" },
      { ...base, id: "two", action: "refund.authorised", amountPence: 2500 },
    ])[0],
  ).toMatchObject({
    approvals: 1,
    refundAuthorisations: 1,
    refundAuthorisedPence: 2500,
  });
});
