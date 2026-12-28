import { beforeAll, afterAll, expect, it, vi, afterEach } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import {
  rebookingAutomationEnabled,
  rebookingUnsubscribeText,
} from "@/modules/notifications/rebooking";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  customer = crypto.randomUUID(),
  pro = crypto.randomUUID(),
  profile = crypto.randomUUID();
async function as(
  who: string,
  sql: string,
  args: unknown[] = [],
  role = "beauty_app",
) {
  return db.transaction(async (tx) => {
    await tx.exec(`SET LOCAL ROLE ${role}`);
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified','true',true)",
      [who],
    );
    return tx.query<{ n: number; ok: boolean }>(sql, args);
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, auth] of [
    [owner, "owner"],
    [customer, "customer"],
    [pro, "pro"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$2||'@example.test',$2)",
      [id, auth],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($1,'admin'),($2,'customer'),($3,'professional')",
    [owner, customer, pro],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
    [profile, pro],
  );
});
afterAll(() => db.close());
afterEach(() => vi.unstubAllEnvs());
it("requires an independent runtime gate and remains disabled in SQL by default", async () => {
  vi.stubEnv("REBOOKING_AUTOMATION_ENABLED", "false");
  vi.stubEnv("PROFESSIONAL_BUSINESS_SUITE_ENABLED", "true");
  expect(rebookingAutomationEnabled()).toBe(false);
  expect(
    (
      await as(
        "",
        "SELECT beauty.prepare_rebooking_reminders(20,NULL) AS n",
        [],
        "beauty_payment_worker",
      )
    ).rows[0].n,
  ).toBe(0);
  await expect(
    as(
      "",
      "SELECT beauty.prepare_rebooking_reminders_guarded_base(20,NULL)",
      [],
      "beauty_payment_worker",
    ),
  ).rejects.toThrow();
  await expect(
    as("customer", "SELECT * FROM beauty.rebooking_automation_reservations"),
  ).rejects.toThrow();
});
it("keeps Owner controls exclusive and professional settings bound to the actual signed-in profile", async () => {
  await expect(
    as(
      "pro",
      "SELECT beauty.owner_set_rebooking_automation(true,25,100,'Cannot change Owner controls')",
    ),
  ).rejects.toThrow("FORBIDDEN");
  await as(
    "owner",
    "SELECT beauty.owner_set_rebooking_automation(false,25,100,'Reviewed isolated reminder safeguards')",
  );
  await expect(
    as("customer", "SELECT beauty.set_my_rebooking_automation(false,28)"),
  ).rejects.toThrow("FORBIDDEN");
  await as("pro", "SELECT beauty.set_my_rebooking_automation(false,28)");
});
it("uses London delivery windows with daylight saving correctly", async () => {
  for (const [at, expected] of [
    ["2026-12-27T08:59:00Z", false],
    ["2026-12-27T09:00:00Z", true],
    ["2026-12-27T20:00:00Z", false],
    ["2026-07-01T08:00:00Z", true],
    ["2026-07-01T19:00:00Z", false],
  ])
    expect(
      (
        await db.query<{ ok: boolean }>(
          "SELECT beauty.rebooking_delivery_window($1) AS ok",
          [at],
        )
      ).rows[0].ok,
    ).toBe(expected);
});
it("repeated global unsubscribe revokes named preferences even while global email consent is already off", async () => {
  await db.query(
    "INSERT INTO beauty.customer_rebooking_preferences(customer_id,professional_id,enabled,interval_days) VALUES($1,$2,true,28)",
    [customer, profile],
  );
  await db.query(
    "INSERT INTO beauty.marketing_preferences(user_id,rebooking) VALUES($1,false)",
    [customer],
  );
  const token = (
    await db.query<{ token: string }>(
      "SELECT unsubscribe_token AS token FROM beauty.marketing_preferences WHERE user_id=$1",
      [customer],
    )
  ).rows[0].token;
  for (let i = 0; i < 2; i++) {
    await db.query(
      "UPDATE beauty.customer_rebooking_preferences SET enabled=true WHERE customer_id=$1",
      [customer],
    );
    expect(
      (
        await as(
          "",
          "SELECT beauty.unsubscribe_marketing($1) AS ok",
          [token],
          "beauty_payment_worker",
        )
      ).rows[0].ok,
    ).toBe(true);
    expect(
      (
        await db.query<{ enabled: boolean }>(
          "SELECT enabled FROM beauty.customer_rebooking_preferences WHERE customer_id=$1",
          [customer],
        )
      ).rows[0].enabled,
    ).toBe(false);
  }
  expect(rebookingUnsubscribeText(token, "https://glohaus.test")).toContain(
    `/marketing/unsubscribe?token=${token}`,
  );
  expect(rebookingUnsubscribeText(null, "https://glohaus.test")).toBe("");
});
