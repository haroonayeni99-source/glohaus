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
it("excludes refunds, disputes and active marketplace complaints on the latest visit without falling back to an older visit", async () => {
  const service = crypto.randomUUID(),
    booking = crypto.randomUUID(),
    older = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.professional_trust_status(professional_id,verification_status) VALUES($1,'verified')",
    [profile],
  );
  await db.query(
    "INSERT INTO beauty.services(id,professional_id,name,duration_minutes,price_pence,deposit_pence) VALUES($1,$2,'Isolated service',60,10000,1500)",
    [service, profile],
  );
  await db.query(
    "UPDATE beauty.customer_rebooking_preferences SET enabled=true WHERE customer_id=$1",
    [customer],
  );
  for (const [id, days] of [
    [booking, 40],
    [older, 60],
  ]) {
    await db.query(
      "INSERT INTO beauty.bookings(id,professional_id,customer_id,service_id,service_name,customer_name,professional_name,starts_at,ends_at,duration_minutes,price_pence,deposit_pence,status,hold_expires_at,completed_at) VALUES($1,$2,$3,$4,'Nails','Customer','Studio',now()-$5::integer*interval '1 day',now()-$5::integer*interval '1 day'+interval '1 hour',60,10000,1500,'completed',now(),now()-$5::integer*interval '1 day')",
      [id, profile, customer, service, days],
    );
    await db.query(
      "INSERT INTO beauty.payments(booking_id,captured_pence,status) VALUES($1,1500,'paid')",
      [id],
    );
  }
  const eligible = async () =>
    (
      await db.query<{ id: string | null }>(
        "SELECT beauty.rebooking_latest_eligible_booking($1,$2) AS id",
        [customer, profile],
      )
    ).rows[0].id;
  expect(await eligible()).toBe(booking);
  await expect(
    as("customer", "SELECT beauty.set_my_rebooking_service_interval($1,90)", [
      service,
    ]),
  ).rejects.toThrow("FORBIDDEN");
  await as("pro", "SELECT beauty.set_my_rebooking_service_interval($1,90)", [
    service,
  ]);
  expect(await eligible()).toBeNull();
  await as("pro", "SELECT beauty.set_my_rebooking_service_interval($1,NULL)", [
    service,
  ]);
  expect(await eligible()).toBe(booking);
  await db.query(
    "UPDATE beauty.payments SET refunded_pence=100,status='partially_refunded' WHERE booking_id=$1",
    [booking],
  );
  expect(await eligible()).toBeNull();
  await db.query(
    "UPDATE beauty.payments SET refunded_pence=0,status='paid' WHERE booking_id=$1",
    [booking],
  );
  await db.query(
    "INSERT INTO beauty.marketplace_payment_holds(original_kind,original_id,customer_id,professional_id,proceeds_pence,reason) VALUES('booking',$1,$2,$3,0,'Reviewing customer complaint')",
    [booking, customer, profile],
  );
  expect(await eligible()).toBeNull();
  await db.query(
    "UPDATE beauty.marketplace_payment_holds SET released_at=now(),released_by=$1,release_reason='Evidence review completed'",
    [owner],
  );
  await db.query(
    "INSERT INTO beauty.booking_disputes(booking_id,stripe_dispute_id,stripe_payment_intent_id,amount_pence,currency,status) VALUES($1,'dp_reminder_fixture','pi_reminder_fixture',1500,'gbp','under_review')",
    [booking],
  );
  expect(await eligible()).toBeNull();
});
