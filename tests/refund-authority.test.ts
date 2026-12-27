import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const users = {
  owner: crypto.randomUUID(),
  a: crypto.randomUUID(),
  b: crypto.randomUUID(),
};
const sources = Array.from({ length: 5 }, () => crypto.randomUUID());
async function as(
  who: keyof typeof users,
  sql: string,
  values: unknown[] = [],
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified','true',true)",
      [who],
    );
    return tx.query<{ data: unknown }>(sql, values);
  });
}
async function reserve(
  who: keyof typeof users,
  source: string,
  amount: number,
  request = crypto.randomUUID(),
) {
  return (
    await as(
      who,
      "SELECT beauty.reserve_refund_authority($1,$2,$3,'Reviewed refund evidence and eligibility') AS data",
      [request, source, amount],
    )
  ).rows[0].data as {
    reserved: boolean;
    requiresOwnerApproval?: boolean;
    platformExposurePence?: number;
  };
}
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [name, id] of Object.entries(users)) {
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$3,$2)",
      [id, name, name + "@example.test"],
    );
    await db.query(
      "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,$2)",
      [id, name === "owner" ? "owner" : "admin"],
    );
    if (name !== "owner")
      await as(
        "owner",
        "SELECT beauty.owner_set_admin_access($1,true,ARRAY['refunds.authorise'],0)",
        [id],
      );
  }
  for (const id of sources)
    await db.query(
      "INSERT INTO beauty.refund_authority_sources(id,kind,original_id,captured_pence,provider_recoverable_pence) VALUES($1,'booking',$2,50000,40000)",
      [id, crypto.randomUUID()],
    );
});
afterAll(() => db.close());
it("aggregates split refunds across admins, preserves replay and escalates instead of authorising excess", async () => {
  const request = crypto.randomUUID();
  expect((await reserve("a", sources[0], 3000, request)).reserved).toBe(true);
  expect((await reserve("a", sources[0], 3000, request)).reserved).toBe(true);
  expect((await reserve("b", sources[0], 2000)).reserved).toBe(true);
  expect(await reserve("a", sources[0], 1)).toMatchObject({
    reserved: false,
    requiresOwnerApproval: true,
  });
  expect(
    (
      await db.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM beauty.refund_authority_reservations WHERE source_id=$1",
        [sources[0]],
      )
    ).rows[0].n,
  ).toBe(2);
});
it("enforces daily cumulative admin authority across original payments and keeps Owner eligibility limits", async () => {
  await reserve("a", sources[1], 5000);
  await reserve("a", sources[2], 5000);
  await reserve("a", sources[3], 2000);
  expect(await reserve("a", sources[4], 1)).toMatchObject({
    reserved: false,
    requiresOwnerApproval: true,
  });
  await expect(reserve("owner", sources[4], 50001)).rejects.toThrow(
    "REFUND_EXCEEDS_ELIGIBILITY",
  );
  expect(
    (await reserve("owner", sources[4], 45000)).platformExposurePence,
  ).toBe(5000);
  await expect(
    as("a", "SELECT beauty.owner_refund_authority_limits(10000,30000)"),
  ).rejects.toThrow("FORBIDDEN");
});
