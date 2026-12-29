import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import type { ResolutionPage } from "@/modules/resolution-centre/domain";
const db = await createTestDatabase();
const learner = crypto.randomUUID(),
  provider = crypto.randomUUID(),
  owner = crypto.randomUUID(),
  stranger = crypto.randomUUID();
const pro = crypto.randomUUID(),
  service = crypto.randomUUID(),
  booking = crypto.randomUUID(),
  order = crypto.randomUUID(),
  course = crypto.randomUUID(),
  academyBooking = crypto.randomUUID();
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const id of [learner, provider, owner, stranger])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1::uuid,$1::text,$2,'Case fixture')",
      [id, id + "@example.test"],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [owner],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
    [pro, provider],
  );
  await db.query(
    "INSERT INTO beauty.professional_trust_status(professional_id,verification_status) VALUES($1,'verified') ON CONFLICT(professional_id) DO UPDATE SET verification_status='verified'",
    [pro],
  );
  await db.query(
    "INSERT INTO beauty.services(id,professional_id,name,duration_minutes,price_pence,deposit_pence) VALUES($1,$2,'Case fixture',60,10000,1000)",
    [service, pro],
  );
  await db.query(
    "INSERT INTO beauty.bookings(id,professional_id,customer_id,service_id,service_name,customer_name,professional_name,starts_at,ends_at,duration_minutes,price_pence,deposit_pence,status,hold_expires_at) VALUES($1,$2,$3,$4,'Service case','Customer','Studio',now()+interval '1 day',now()+interval '1 day 1 hour',60,10000,2000,'cancelled',now())",
    [booking, pro, learner, service],
  );
  await db.query(
    "INSERT INTO beauty.payments(booking_id,captured_pence,status) VALUES($1,1000,'paid')",
    [booking],
  );
  await db.query(
    "INSERT INTO beauty.refund_decisions(booking_id,actor_id,reasonable_cause_accepted,refund_percent,amount_pence,reason) VALUES($1,$2,true,100,1000,'Service refund evidence')",
    [booking, provider],
  );
  await db.query(
    "INSERT INTO beauty.product_orders(id,checkout_reference,provider_payment_intent_id,customer_id,professional_id,professional_name,subtotal_pence,total_pence,recipient_name,address_line1,city,postcode,country_code) VALUES($1,$2,'pi_case',$3,$4,'Studio',5000,5000,'Customer','1 Test Street','London','SE1 1AA','GB')",
    [order, crypto.randomUUID(), learner, pro],
  );
  await db.query(
    "INSERT INTO beauty.product_order_refund_decisions(order_id,actor_id,previous_status,amount_pence,reason) VALUES($1,$2,'paid',5000,'Product refund evidence')",
    [order, provider],
  );
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Trainer','Verified evidence','verified',now()+interval '30 days','academy-draft-1')",
    [provider],
  );
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Academy case','Training programme description','Braiding','attendance',now()+interval '1 day',now()+interval '2 days','London',5,10000,'published')",
    [course, provider],
  );
  await db.query(
    "INSERT INTO beauty.academy_bookings(id,course_id,trainer_id,learner_id,payment_option,source,agreement) VALUES($1,$2,$3,$4,'full','platform','academy-draft-1')",
    [academyBooking, course, provider, learner],
  );
  await db.query(
    "INSERT INTO beauty.academy_cases(booking_id,kind,reason) VALUES($1,'dispute','Academy case evidence')",
    [academyBooking],
  );
});
afterAll(() => db.close());
async function read(
  actor: string,
  isOwner = false,
  before: string | null = null,
  key: string | null = null,
  mfa = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [actor, String(mfa)],
    );
    return (
      await tx.query<{ data: ResolutionPage }>(
        "SELECT beauty.marketplace_resolution_overview($1,$2,$3) AS data",
        [isOwner, before, key],
      )
    ).rows[0].data;
  });
}
it("combines all three marketplaces while isolating unrelated accounts", async () => {
  for (const actor of [learner, provider, owner]) {
    const page = await read(actor, actor === owner);
    expect(page.cases.map((c) => c.source).sort()).toEqual([
      "academy",
      "product",
      "service",
    ]);
    expect(page.hasMore).toBe(false);
  }
  expect((await read(stranger)).cases).toEqual([]);
  await expect(read(stranger, true)).rejects.toThrow("FORBIDDEN");
  await expect(read(owner, true, null, null, false)).rejects.toThrow();
});
it("uses a stable exclusive cursor and rejects half-specified cursors", async () => {
  const page = await read(learner),
    last = page.cases.at(-1)!;
  expect((await read(learner, false, last.updated_at, last.key)).cases).toEqual(
    [],
  );
  await expect(read(learner, false, last.updated_at, null)).rejects.toThrow(
    "INVALID_CURSOR",
  );
});

async function evidence(
  actor: string,
  key: string,
  body: string,
  request = false,
  mfa = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [actor, String(mfa)],
    );
    return (
      await tx.query<{ id: string }>(
        "SELECT beauty.marketplace_resolution_message($1,$2,$3) AS id",
        [key, body, request],
      )
    ).rows[0].id;
  });
}
it("shares evidence across all case adapters while denying unrelated writers and self-review", async () => {
  const cases = (await read(learner)).cases;
  for (const c of cases) {
    await evidence(learner, c.key, "Customer evidence reference");
    await evidence(provider, c.key, "Provider evidence reference");
    await evidence(
      owner,
      c.key,
      "Please provide attendance and payment evidence",
      true,
    );
    await expect(
      evidence(stranger, c.key, "Unauthorised evidence"),
    ).rejects.toThrow("FORBIDDEN");
    await expect(
      evidence(provider, c.key, "Self review evidence request", true),
    ).rejects.toThrow("FORBIDDEN");
    await expect(
      evidence(owner, c.key, "Unverified staff evidence request", true, false),
    ).rejects.toThrow();
    const thread = await db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE beauty_app");
      await tx.query("SELECT set_config('app.auth_id',$1,true)", [learner]);
      return (
        await tx.query<{
          data: { messages: { body: string; actor?: string }[] };
        }>("SELECT beauty.marketplace_resolution_messages($1,false) AS data", [
          c.key,
        ])
      ).rows[0].data;
    });
    expect(thread.messages).toHaveLength(3);
    expect(thread.messages.every((m) => !("actor" in m))).toBe(true);
  }
  expect(
    (
      await db.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM beauty.marketplace_resolution_messages",
      )
    ).rows[0].n,
  ).toBe(6);
});
it("keeps evidence append-only and does not permit new evidence on final refund results", async () => {
  const item = (await read(learner)).cases.find((c) => c.source === "product")!;
  await db.query(
    "UPDATE beauty.product_order_refund_decisions SET status='succeeded' WHERE id=$1",
    [item.id],
  );
  await expect(
    evidence(learner, item.key, "Late replacement evidence"),
  ).rejects.toThrow("INVALID_TRANSITION");
  await expect(
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE beauty_app");
      await tx.exec("DELETE FROM beauty.marketplace_resolution_messages");
    }),
  ).rejects.toThrow(/permission denied/);
});
