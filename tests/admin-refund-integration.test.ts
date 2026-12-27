import { afterAll, beforeAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  admin = crypto.randomUUID(),
  pro = crypto.randomUUID(),
  customer = crypto.randomUUID(),
  profile = crypto.randomUUID(),
  service = crypto.randomUUID();
async function as(
  who: string,
  sql: string,
  params: unknown[] = [],
  mfa = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return tx.query<{
      data: {
        decisionId: string;
        amountPence: number;
        status: string;
        replayed?: boolean;
      };
    }>(sql, params);
  });
}
async function fixture(captured: number) {
  const booking = crypto.randomUUID(),
    decision = crypto.randomUUID(),
    appeal = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.bookings(id,professional_id,customer_id,service_id,service_name,customer_name,professional_name,starts_at,ends_at,duration_minutes,price_pence,deposit_pence,status,hold_expires_at,cancelled_at,cancellation_actor) VALUES($1,$2,$3,$4,'Nails','Customer','Studio',now()+interval '2 hours',now()+interval '3 hours',60,10000,1500,'cancelled',now(),now(),'customer')",
    [booking, profile, customer, service],
  );
  await db.query(
    "INSERT INTO beauty.payments(booking_id,captured_pence,status,stripe_payment_intent_id,updated_at) VALUES($1,$2,'paid',$3,now()-interval '2 hours')",
    [booking, captured, "pi_" + booking],
  );
  await db.query(
    "INSERT INTO beauty.refund_decisions(id,booking_id,actor_id,reasonable_cause_accepted,refund_percent,amount_pence,reason,status) VALUES($1,$2,$3,false,0,0,'Late cancellation was not accepted','no_refund')",
    [decision, booking, pro],
  );
  await db.query(
    "INSERT INTO beauty.refund_appeals(id,booking_id,refund_decision_id,customer_id,reason) VALUES($1,$2,$3,$4,'Please review the documented cancellation evidence')",
    [appeal, booking, decision, customer],
  );
  return { booking, decision, appeal };
}
const resolve = (who: string, appeal: string, percentage = 100) =>
  as(
    who,
    "SELECT beauty.resolve_refund_appeal_with_authority($1,true,$2,'Reviewed refund evidence and eligibility') AS data",
    [appeal, percentage],
  );
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [owner, "owner"],
    [admin, "admin"],
    [pro, "pro"],
    [customer, "customer"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$2||'@example.test',$2)",
      [id, name],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($1,'admin'),($2,'admin'),($3,'professional')",
    [owner, admin, pro],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
    [profile, pro],
  );
  await db.query(
    "INSERT INTO beauty.professional_trust_status(professional_id,verification_status) VALUES($1,'verified')",
    [profile],
  );
  await db.query(
    "INSERT INTO beauty.services(id,professional_id,name,duration_minutes,price_pence,deposit_pence) VALUES($1,$2,'Nails',60,10000,1500)",
    [service, profile],
  );
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,true,ARRAY['refunds.authorise'],0)",
    [admin],
  );
});
afterAll(() => db.close());
it("reserves the actual original booking and replays the same decision without double authority", async () => {
  const f = await fixture(4000);
  const r = (await resolve("admin", f.appeal)).rows[0].data;
  expect(r).toMatchObject({
    decisionId: f.decision,
    amountPence: 4000,
    status: "queued",
  });
  expect((await resolve("admin", f.appeal)).rows[0].data).toMatchObject({
    decisionId: f.decision,
    replayed: true,
  });
  const records = await db.query<{ original_id: string; amount_pence: number }>(
    "SELECT s.original_id,r.amount_pence::integer FROM beauty.refund_authority_sources s JOIN beauty.refund_authority_reservations r ON r.source_id=s.id WHERE r.request_id=$1",
    [f.decision],
  );
  expect(records.rows).toEqual([
    { original_id: f.booking, amount_pence: 4000 },
  ]);
});
it("rolls back appeal, decision and queue on over-limit authorisation and allows Owner review", async () => {
  const f = await fixture(10000);
  await expect(resolve("admin", f.appeal)).rejects.toThrow(
    "OWNER_REFUND_APPROVAL_REQUIRED",
  );
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.refund_appeals WHERE id=$1",
        [f.appeal],
      )
    ).rows[0].status,
  ).toBe("open");
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.refund_decisions WHERE id=$1",
        [f.decision],
      )
    ).rows[0].status,
  ).toBe("no_refund");
  expect(
    (
      await db.query(
        "SELECT request_id FROM beauty.refund_authority_reservations WHERE request_id=$1",
        [f.decision],
      )
    ).rows,
  ).toHaveLength(0);
  expect((await resolve("owner", f.appeal)).rows[0].data).toMatchObject({
    amountPence: 10000,
    status: "queued",
  });
});
it("enforces daily budget across separate bookings, requires MFA and permission, and never increases an existing refund", async () => {
  const f = await fixture(4000);
  await expect(resolve("customer", f.appeal)).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "admin",
      "SELECT beauty.resolve_refund_appeal_with_authority($1,true,100,'Reviewed refund evidence and eligibility')",
      [f.appeal],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  await resolve("admin", f.appeal);
  const next = await fixture(4000);
  await resolve("admin", next.appeal);
  const excess = await fixture(4000);
  await expect(resolve("admin", excess.appeal)).rejects.toThrow(
    "OWNER_REFUND_APPROVAL_REQUIRED",
  );
  await expect(resolve("admin", f.appeal, 50)).rejects.toThrow(
    "INVALID_REQUEST",
  );
  expect(
    (
      await db.query<{ total: number }>(
        "SELECT sum(amount_pence)::integer AS total FROM beauty.refund_authority_reservations WHERE actor_id=$1 AND NOT owner_override",
        [admin],
      )
    ).rows[0].total,
  ).toBe(12000);
});
it.skipIf(process.env.GLOHAUS_NATIVE_DATABASE !== "1")(
  "serialises simultaneous real PostgreSQL decisions at the remaining daily boundary",
  async () => {
    // Prior accepted admin total is £120. Two independent £20 requests race for
    // the remaining £30; only one may become a processor-eligible queue record.
    const a = await fixture(2000),
      b = await fixture(2000);
    const results = await Promise.allSettled([
      resolve("admin", a.appeal),
      resolve("admin", b.appeal),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(
      (
        await db.query<{ total: number }>(
          "SELECT sum(amount_pence)::integer AS total FROM beauty.refund_authority_reservations WHERE actor_id=$1 AND NOT owner_override",
          [admin],
        )
      ).rows[0].total,
    ).toBe(14000);
  },
);

it("requires reconciliation of a stale uncertain queued booking refund without allocating another allowance", async () => {
  const f = await fixture(1000);
  await resolve("owner", f.appeal);
  await db.query(
    "UPDATE beauty.refund_decisions SET overridden_at=now()-interval '24 hours' WHERE id=$1",
    [f.decision],
  );
  await expect(resolve("owner", f.appeal)).rejects.toThrow(
    "REFUND_RECONCILIATION_REQUIRED",
  );
  expect(
    (
      await db.query(
        "SELECT request_id FROM beauty.refund_authority_reservations WHERE request_id=$1",
        [f.decision],
      )
    ).rows,
  ).toHaveLength(1);
});
