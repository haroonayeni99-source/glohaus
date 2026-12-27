import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const alice = crypto.randomUUID(),
  bob = crypto.randomUUID(),
  profile = crypto.randomUUID();
let application: string;
async function as(who: string, sql: string, values: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true)", [who]);
    return tx.query<{ data: { id: string } | null }>(sql, values);
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'alice','alice@example.test','Alice'),($2,'bob','bob@example.test','Bob')",
    [alice, bob],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'professional'),($2,'professional')",
    [alice, bob],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2),($3,$4)",
    [profile, alice, crypto.randomUUID(), bob],
  );
  application = (
    await db.query<{ id: string }>(
      "INSERT INTO beauty.support_requests(name,email,topic,reference,message,rate_key,access_hash) VALUES('Studio','alice@example.test','Professional account','Academy application: independent trainer',$1,repeat('b',64),repeat('a',64)) RETURNING id",
      [
        "Professional profile: " +
          profile +
          "\n\nSupporting course and safety information",
      ],
    )
  ).rows[0].id;
});
afterAll(() => db.close());
it("links using private receipt plus authenticated profile ownership, supports another device and rejects cross-account claims", async () => {
  await expect(
    as("alice", "SELECT beauty.link_my_application($1,repeat('c',64))", [
      application,
    ]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("bob", "SELECT beauty.link_my_application($1,repeat('a',64))", [
      application,
    ]),
  ).rejects.toThrow("FORBIDDEN");
  await as("alice", "SELECT beauty.link_my_application($1,repeat('a',64))", [
    application,
  ]);
  expect(
    (await as("alice", "SELECT beauty.my_application_case() AS data")).rows[0]
      .data?.id,
  ).toBe(application);
  expect(
    (await as("bob", "SELECT beauty.my_application_case() AS data")).rows[0]
      .data,
  ).toBeNull();
  await expect(
    as("bob", "SELECT * FROM beauty.application_accounts"),
  ).rejects.toThrow();
});
