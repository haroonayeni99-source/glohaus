import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  admin = crypto.randomUUID();
async function as(
  who: string,
  sql: string,
  values: unknown[] = [],
  mfa = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return tx.query(sql, values);
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,'admin','admin@example.test','Admin')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'admin')",
    [owner, admin],
  );
});
afterAll(() => db.close());
it("defaults to no permissions, supports immediate revocation and denies self-elevation and Owner modification", async () => {
  await expect(
    as("admin", "SELECT beauty.require_admin_permission('trainers.approve')"),
  ).rejects.toThrow("FORBIDDEN");
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,true,ARRAY['trainers.approve'],0)",
    [admin],
  );
  await as(
    "admin",
    "SELECT beauty.require_admin_permission('trainers.approve','Reviewed portfolio and safety evidence',true)",
  );
  await expect(
    as("admin", "SELECT beauty.require_admin_permission('refunds.authorise')"),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "admin",
      "SELECT beauty.require_admin_permission('trainers.approve','ok',true)",
    ),
  ).rejects.toThrow("EXPLANATION_REQUIRED");
  await expect(
    as(
      "admin",
      "SELECT beauty.owner_set_admin_access($1,true,ARRAY['refunds.authorise'],1)",
      [admin],
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "owner",
      "SELECT beauty.owner_set_admin_access($1,true,ARRAY['trainers.approve'],0)",
      [owner],
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "admin",
      "SELECT beauty.require_admin_permission('trainers.approve')",
      [],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,false,ARRAY['trainers.approve'],1)",
    [admin],
  );
  await expect(
    as("admin", "SELECT beauty.require_admin_permission('trainers.approve')"),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("owner", "DELETE FROM beauty.delegated_admin_audit"),
  ).rejects.toThrow();
});
