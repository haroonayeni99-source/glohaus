import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase(),
  owner = crypto.randomUUID(),
  admin = crypto.randomUUID(),
  pro = crypto.randomUUID(),
  customer = crypto.randomUUID(),
  profile = crypto.randomUUID();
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
    return tx.query<{
      data: {
        id: string;
        status: string;
        amountPence: number;
        replayed?: boolean;
      };
    }>(sql, values);
  });
}
const refund = (who: string, id: string) =>
  as(
    who,
    "SELECT beauty.admin_product_refund_with_authority($1,'Reviewed order cancellation and refund eligibility') AS data",
    [id],
  );
async function order(amount: number, shipped = false) {
  const id = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.product_orders(id,checkout_reference,provider_payment_intent_id,customer_id,professional_id,professional_name,subtotal_pence,total_pence,recipient_name,address_line1,city,postcode,country_code,status,shipped_at,tracking_carrier,tracking_number) VALUES($1,$2,$3,$4,$5,'Studio',$6,$6,'Customer','Fixture address','London','SE1 1AA','GB',$7,CASE WHEN $8 THEN now() END,CASE WHEN $8 THEN 'Royal Mail' END,CASE WHEN $8 THEN 'TEST123' END)",
    [
      id,
      crypto.randomUUID(),
      "pi_" + id,
      customer,
      profile,
      amount,
      shipped ? "shipped" : "paid",
      shipped,
    ],
  );
  return id;
}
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
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'admin')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
    [profile, pro],
  );
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,true,ARRAY['refunds.authorise'],0)",
    [admin],
  );
});
afterAll(() => db.close());
it("uses the original order, requires permission/MFA and preserves safe replay", async () => {
  const id = await order(4000);
  await expect(refund("customer", id)).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "admin",
      "SELECT beauty.admin_product_refund_with_authority($1,'Reviewed order cancellation and refund eligibility')",
      [id],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  const d = (await refund("admin", id)).rows[0].data;
  expect(d).toMatchObject({ status: "queued", amountPence: 4000 });
  expect((await refund("admin", id)).rows[0].data).toMatchObject({
    id: d.id,
    replayed: true,
  });
  expect(
    (
      await db.query<{ original_id: string }>(
        "SELECT s.original_id FROM beauty.refund_authority_sources s JOIN beauty.refund_authority_reservations r ON r.source_id=s.id WHERE r.request_id=$1",
        [d.id],
      )
    ).rows[0].original_id,
  ).toBe(id);
});
it("rolls back over-limit decisions, retains fulfilment guards, and permits Owner eligibility review", async () => {
  const id = await order(10000);
  await expect(refund("admin", id)).rejects.toThrow(
    "OWNER_REFUND_APPROVAL_REQUIRED",
  );
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.product_orders WHERE id=$1",
        [id],
      )
    ).rows[0].status,
  ).toBe("paid");
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.product_order_refund_decisions WHERE order_id=$1",
        [id],
      )
    ).rows,
  ).toHaveLength(0);
  expect((await refund("owner", id)).rows[0].data).toMatchObject({
    amountPence: 10000,
    status: "queued",
  });
  await expect(refund("owner", await order(1000, true))).rejects.toThrow(
    "INVALID_TRANSITION",
  );
});
it("shares daily authority with service bookings and omits private shipping details from the queue", async () => {
  const serviceSource = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.refund_authority_sources(id,kind,original_id,captured_pence,provider_recoverable_pence) VALUES($1,'booking',$2,10000,0)",
    [serviceSource, crypto.randomUUID()],
  );
  await as(
    "admin",
    "SELECT beauty.reserve_refund_authority($1,$2,1000,'Reviewed service refund evidence and eligibility')",
    [crypto.randomUUID(), serviceSource],
  );
  await refund("admin", await order(5000));
  await refund("admin", await order(5000));
  await expect(refund("admin", await order(1001))).rejects.toThrow(
    "OWNER_REFUND_APPROVAL_REQUIRED",
  );
  expect(
    (
      await db.query<{ total: number }>(
        "SELECT sum(amount_pence)::int AS total FROM beauty.refund_authority_reservations WHERE actor_id=$1",
        [admin],
      )
    ).rows[0].total,
  ).toBe(15000);
  const queue = JSON.stringify(
    (await as("admin", "SELECT beauty.admin_product_refund_queue() AS data"))
      .rows[0].data,
  );
  expect(queue).not.toContain("Fixture address");
  expect(queue).not.toContain("customer@example.test");
});

it("blocks stale uncertain queued retries without consuming new authority", async () => {
  const id = await order(500);
  const d = (await refund("owner", id)).rows[0].data;
  await db.query(
    "UPDATE beauty.product_order_refund_decisions SET created_at=now()-interval '24 hours' WHERE id=$1",
    [d.id],
  );
  await expect(refund("owner", id)).rejects.toThrow(
    "REFUND_RECONCILIATION_REQUIRED",
  );
  expect(
    (
      await db.query(
        "SELECT request_id FROM beauty.refund_authority_reservations WHERE request_id=$1",
        [d.id],
      )
    ).rows,
  ).toHaveLength(1);
});
