import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase(),
  owner = crypto.randomUUID(),
  admin = crypto.randomUUID(),
  old = crypto.randomUUID(),
  fresh = crypto.randomUUID(),
  unseen = crypto.randomUUID(),
  adminAuth = crypto.randomUUID();
async function as(who: string, sql: string, values: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified','true',true)",
      [who === "admin" ? adminAuth : who],
    );
    return tx.query(sql, values);
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,$3,'admin@example.test','Admin')",
    [owner, admin, adminAuth],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'admin')",
    [owner, admin],
  );
});
afterAll(() => db.close());
it("rejects old sessions even after access is restored and accepts a fresh authenticated session", async () => {
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,true,ARRAY['applications.view'],0)",
    [admin],
  );
  await db.query(
    "INSERT INTO auth.sessions(id,user_id,created_at) VALUES($1,$2,now()-interval '1 day'),($3,$2,now()-interval '1 day')",
    [old, adminAuth, unseen],
  );
  await as("admin", "SELECT beauty.check_delegated_admin_session($1)", [old]);
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,false,ARRAY['applications.view'],1)",
    [admin],
  );
  await expect(
    as("admin", "SELECT beauty.check_delegated_admin_session($1)", [old]),
  ).rejects.toThrow("FORBIDDEN");
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,true,ARRAY['applications.view'],2)",
    [admin],
  );
  await expect(
    as("admin", "SELECT beauty.check_delegated_admin_session($1)", [old]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("admin", "SELECT beauty.check_delegated_admin_session($1)", [unseen]),
  ).rejects.toThrow("FORBIDDEN");
  await db.query(
    "INSERT INTO auth.sessions(id,user_id,created_at) VALUES($1,$2,clock_timestamp())",
    [fresh, adminAuth],
  );
  await as("admin", "SELECT beauty.check_delegated_admin_session($1)", [fresh]);
  await db.query("DELETE FROM auth.sessions WHERE id=$1", [fresh]);
  await expect(
    as("admin", "SELECT beauty.check_delegated_admin_session($1)", [fresh]),
  ).rejects.toThrow("FORBIDDEN");
});
it("does not manufacture MFA assurance for a general account request", async () => {
  const { enforceAdminSession } =
    await import("@/modules/admin-permissions/session");
  const previous = process.env.ADMIN_SESSION_ENFORCEMENT_ENABLED;
  process.env.ADMIN_SESSION_ENFORCEMENT_ENABLED = "true";
  try {
    await expect(
      enforceAdminSession(
        {
          query: async () => {
            throw Error("Must not query");
          },
        },
        {
          id: admin,
          authId: "admin",
          email: "admin@example.test",
          displayName: "Admin",
          status: "active",
          roles: ["admin"],
          professionalId: null,
        },
        {
          authId: "admin",
          email: "admin@example.test",
          displayName: "Admin",
          secondFactorAge: null,
          sessionId: old,
        },
      ),
    ).rejects.toMatchObject({ code: "MFA_REQUIRED" });
  } finally {
    if (previous === undefined)
      delete process.env.ADMIN_SESSION_ENFORCEMENT_ENABLED;
    else process.env.ADMIN_SESSION_ENFORCEMENT_ENABLED = previous;
  }
});
