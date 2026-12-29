import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
beforeAll(() => applyTestMigrations(db));
afterAll(() => db.close());
async function fixture() {
  const id = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1::uuid,$1::text,$2,'Trainer')",
    [id, id + "@example.test"],
  );
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Independent','Reviewed evidence','verified',now()+interval '30 days','academy-draft-1')",
    [id],
  );
  return id;
}
async function app(actor: string, sql: string, values: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true)", [actor]);
    return tx.query<{
      data: {
        trainerId: string;
        accountId: string | null;
        requestedAt: string | null;
      };
    }>(sql, values);
  });
}
async function record(actor: string, account: string, transfers: boolean) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_payment_worker");
    return tx.query("SELECT beauty.academy_connect_result($1,$2,$3,false)", [
      actor,
      account,
      transfers,
    ]);
  });
}
it("reserves one stable independent-trainer binding without requiring a professional profile", async () => {
  const id = await fixture();
  const first = (
    await app(id, "SELECT beauty.academy_connect_context(true) AS data")
  ).rows[0].data;
  expect(first).toMatchObject({ trainerId: id, accountId: null });
  const second = (
    await app(id, "SELECT beauty.academy_connect_context(true) AS data")
  ).rows[0].data;
  expect(second).toEqual(first);
  await record(id, "acct_independent", true);
  expect(
    (await app(id, "SELECT beauty.academy_connect_context(false) AS data"))
      .rows[0].data.accountId,
  ).toBe("acct_independent");
  expect(
    (
      await db.query<{ dest: string | null }>(
        "SELECT beauty.academy_trainer_destination($1) AS dest",
        [id],
      )
    ).rows[0].dest,
  ).toBe("acct_independent");
  await expect(record(id, "acct_replacement", true)).rejects.toThrow(
    "CONNECT_ACCOUNT_MISMATCH",
  );
});
it("does not expose bindings or permit application-side capability forgery; suspended trainers lose eligibility", async () => {
  const id = await fixture(),
    other = await fixture();
  await app(id, "SELECT beauty.academy_connect_context(true)");
  await record(id, "acct_scope", true);
  expect(
    (await app(other, "SELECT beauty.academy_connect_context(false) AS data"))
      .rows[0].data,
  ).toMatchObject({ trainerId: other, accountId: null });
  await expect(
    app(other, "SELECT * FROM beauty.academy_payment_accounts"),
  ).rejects.toThrow(/permission denied/);
  await expect(
    app(id, "SELECT beauty.academy_connect_result($1,'acct_scope',true,true)", [
      id,
    ]),
  ).rejects.toThrow(/permission denied/);
  await db.query(
    "UPDATE beauty.academy_trainers SET status='suspended' WHERE user_id=$1",
    [id],
  );
  await expect(
    app(id, "SELECT beauty.academy_connect_context(true)"),
  ).rejects.toThrow("VERIFICATION_REQUIRED");
  expect(
    (
      await db.query<{ dest: string | null }>(
        "SELECT beauty.academy_trainer_destination($1) AS dest",
        [id],
      )
    ).rows[0].dest,
  ).toBe(null);
});
