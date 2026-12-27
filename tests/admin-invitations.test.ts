import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  recipient = crypto.randomUUID(),
  stranger = crypto.randomUUID();
let invite: string;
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
    return tx.query<{ id: string }>(sql, values);
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [owner, "owner"],
    [recipient, "recipient"],
    [stranger, "stranger"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$3,$2)",
      [id, name, name + "@example.test"],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [owner],
  );
});
afterAll(() => db.close());
it("requires Owner issue, matching authenticated recipient and MFA, with only selected capabilities", async () => {
  await expect(
    as(
      "stranger",
      "SELECT beauty.owner_invite_admin('recipient@example.test',ARRAY['applications.view'])",
    ),
  ).rejects.toThrow("FORBIDDEN");
  invite = (
    await as(
      "owner",
      "SELECT beauty.owner_invite_admin('recipient@example.test',ARRAY['applications.view']) AS id",
    )
  ).rows[0].id;
  await expect(
    as("stranger", "SELECT beauty.accept_my_admin_invitation($1)", [invite]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "recipient",
      "SELECT beauty.accept_my_admin_invitation($1)",
      [invite],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  await as("recipient", "SELECT beauty.accept_my_admin_invitation($1)", [
    invite,
  ]);
  await as(
    "recipient",
    "SELECT beauty.require_admin_permission('applications.view')",
  );
  await expect(
    as(
      "recipient",
      "SELECT beauty.require_admin_permission('refunds.authorise')",
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("recipient", "SELECT beauty.accept_my_admin_invitation($1)", [invite]),
  ).rejects.toThrow("FORBIDDEN");
});
it("cancels pending invitations during removal so an old link cannot restore access", async () => {
  const second = (
    await as(
      "owner",
      "SELECT beauty.owner_invite_admin('recipient@example.test',ARRAY['refunds.authorise']) AS id",
    )
  ).rows[0].id;
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,false,ARRAY['applications.view'],1)",
    [recipient],
  );
  await expect(
    as("recipient", "SELECT beauty.accept_my_admin_invitation($1)", [second]),
  ).rejects.toThrow("FORBIDDEN");
});
