import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase(),
  buyer = crypto.randomUUID(),
  pro = crypto.randomUUID(),
  profile = crypto.randomUUID();
async function as(who: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true)", [who]);
    return tx.query(sql, params);
  });
}
async function order(delivered = false, legacy = false) {
  const id = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.product_orders(id,checkout_reference,provider_payment_intent_id,customer_id,professional_id,professional_name,subtotal_pence,total_pence,professional_proceeds_pence,recipient_name,address_line1,city,postcode,country_code,status,shipped_at,delivered_at,tracking_carrier,tracking_number,release_policy) VALUES($1,$2,$3,$4,$5,'Studio',4000,4000,3500,'Buyer','Fixture','London','SE1 1AA','GB',$6,now()-interval '5 days',CASE WHEN $7 THEN now()-interval '3 days' END,'Royal Mail','TEST123',$8)",
    [
      id,
      crypto.randomUUID(),
      "pi_" + id,
      buyer,
      profile,
      delivered ? "delivered" : "shipped",
      delivered,
      legacy ? "legacy_shipping_48h" : "confirmed_delivery_48h_v1",
    ],
  );
  await db.query(
    "SELECT beauty.record_financial_ledger($1,'payment','product_order',$2,$3,'{}',$4)",
    [
      "product-payment:" + id,
      id,
      profile,
      JSON.stringify([
        { accountCode: "provider_clearing", amountPence: 3500 },
        { accountCode: "professional_pending", amountPence: -3500 },
      ]),
    ],
  );
  return id;
}
const released = async (id: string) =>
  (
    await db.query(
      "SELECT * FROM beauty.financial_ledger_transactions WHERE event_reference=$1",
      ["product-release:" + id],
    )
  ).rows;
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [buyer, "buyer"],
    [pro, "pro"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$2||'@example.test',$2)",
      [id, name],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'customer'),($2,'professional')",
    [buyer, pro],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
    [profile, pro],
  );
});
afterAll(() => db.close());
it("retains historical shipping releases but holds prospective orders until verified delivery plus 48 hours", async () => {
  const legacy = await order(false, true),
    current = await order();
  await db.query("SELECT beauty.run_scheduled_maintenance()");
  expect(await released(legacy)).toHaveLength(1);
  expect(await released(current)).toHaveLength(0);
  await as("buyer", "SELECT beauty.confirm_product_order_delivery($1)", [
    current,
  ]);
  await as("pro", "SELECT beauty.release_my_mature_product_proceeds()");
  await db.query("SELECT beauty.run_scheduled_maintenance()");
  expect(await released(current)).toHaveLength(0);
  await db.query(
    "UPDATE beauty.product_orders SET delivered_at=now()-interval '49 hours' WHERE id=$1",
    [current],
  );
  await db.query("SELECT beauty.run_scheduled_maintenance()");
  expect(await released(current)).toHaveLength(1);
  expect((await released(current))[0]).toMatchObject({
    metadata: { releasePolicy: "confirmed_delivery_plus_48h_v1" },
  });
});
it("blocks alternate premature ledger release and immutable-policy downgrade", async () => {
  const id = await order();
  await expect(
    db.query(
      "SELECT beauty.record_financial_ledger($1,'release','product_order',$2,$3,'{}',$4)",
      [
        "forged-release:" + id,
        id,
        profile,
        JSON.stringify([
          { accountCode: "professional_pending", amountPence: 3500 },
          { accountCode: "professional_available", amountPence: -3500 },
        ]),
      ],
    ),
  ).rejects.toThrow("PRODUCT_RELEASE_NOT_READY");
  await expect(
    db.query(
      "UPDATE beauty.product_orders SET release_policy='legacy_shipping_48h' WHERE id=$1",
      [id],
    ),
  ).rejects.toThrow("IMMUTABLE_RELEASE_POLICY");
  await expect(
    as("pro", "SELECT beauty.confirm_product_order_delivery($1)", [id]),
  ).rejects.toThrow("FORBIDDEN");
});
it("applies the same prospective window in the professional wallet and keeps complaint holds stronger", async () => {
  const id = await order(true);
  await as(
    "buyer",
    "SELECT beauty.open_my_payment_complaint('order',$1,'Delivery evidence requires an Owner investigation')",
    [id],
  );
  await as("pro", "SELECT beauty.release_my_mature_product_proceeds()");
  await db.query("SELECT beauty.run_scheduled_maintenance()");
  expect(await released(id)).toHaveLength(0);
  const another = await order(true);
  await as("pro", "SELECT beauty.release_my_mature_product_proceeds()");
  expect(await released(another)).toHaveLength(1);
});
it("requires valid delivery evidence, rejects future/inverted timestamps, and keeps unknown orders ineligible", async () => {
  const id = await order();
  expect(
    (
      await db.query<{ ready: boolean }>(
        "SELECT beauty.product_release_eligible($1) ready",
        [id],
      )
    ).rows[0].ready,
  ).toBe(false);
  await db.query(
    "UPDATE beauty.product_orders SET status='delivered',delivered_at=now()+interval '1 day' WHERE id=$1",
    [id],
  );
  expect(
    (
      await db.query<{ ready: boolean }>(
        "SELECT beauty.product_release_eligible($1) ready",
        [id],
      )
    ).rows[0].ready,
  ).toBe(false);
  await db.query(
    "UPDATE beauty.product_orders SET delivered_at=now()-interval '6 days' WHERE id=$1",
    [id],
  );
  expect(
    (
      await db.query<{ ready: boolean }>(
        "SELECT beauty.product_release_eligible($1) ready",
        [id],
      )
    ).rows[0].ready,
  ).toBe(false);
  expect(
    (
      await db.query<{ ready: boolean }>(
        "SELECT beauty.product_release_eligible($1) ready",
        [crypto.randomUUID()],
      )
    ).rows[0].ready,
  ).toBe(false);
  await expect(
    as("buyer", "SELECT beauty.product_release_eligible($1)", [id]),
  ).rejects.toThrow(/permission denied/);
});
it("copies the immutable checkout version when an older unpaid checkout is captured after the release migration", async () => {
  const checkout = crypto.randomUUID(),
    product = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.products(id,professional_id,name,price_pence,stock_quantity) VALUES($1,$2,'Snapshot product',4000,2)",
    [product, profile],
  );
  await db.query(
    "INSERT INTO beauty.shop_checkouts(id,customer_id,stripe_session_id,fee_percentage_basis_points,amount_pence,status,expires_at,release_policy) VALUES($1,$2,'cs_legacy_version',0,4000,'checkout_created',now()+interval '1 hour','legacy_shipping_48h')",
    [checkout, buyer],
  );
  await db.query(
    "INSERT INTO beauty.shop_checkout_items(checkout_id,product_id,professional_id,professional_name,product_name,unit_price_pence,quantity,line_total_pence) VALUES($1,$2,$3,'Studio','Snapshot product',4000,1,4000)",
    [checkout, product, profile],
  );
  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_payment_worker");
    await tx.query(
      "SELECT beauty.apply_shop_checkout_payment('evt_legacy_version',$1,'cs_legacy_version','pi_legacy_version',4000,'gbp',$2)",
      [
        checkout,
        JSON.stringify({
          name: "Buyer",
          address: {
            line1: "Fixture address",
            city: "London",
            postal_code: "SE1 1AA",
            country: "GB",
          },
        }),
      ],
    );
  });
  expect(
    (
      await db.query<{ policy: string }>(
        "SELECT release_policy AS policy FROM beauty.product_orders WHERE checkout_reference=$1",
        [checkout],
      )
    ).rows[0].policy,
  ).toBe("legacy_shipping_48h");
  await expect(
    db.query(
      "UPDATE beauty.shop_checkouts SET release_policy='confirmed_delivery_48h_v1' WHERE id=$1",
      [checkout],
    ),
  ).rejects.toThrow("IMMUTABLE_RELEASE_POLICY");
});
