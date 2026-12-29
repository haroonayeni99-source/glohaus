import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  customer = crypto.randomUUID(),
  other = crypto.randomUUID(),
  pro = crypto.randomUUID(),
  profile = crypto.randomUUID();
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
      data: { id: string; status: string }[] | { id: string; status: string };
    }>(sql, params);
  });
}
async function order(released = false) {
  const id = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.product_orders(id,checkout_reference,provider_payment_intent_id,customer_id,professional_id,professional_name,subtotal_pence,total_pence,professional_proceeds_pence,recipient_name,address_line1,city,postcode,country_code,status,delivered_at,shipped_at,tracking_carrier,tracking_number) VALUES($1,$2,$3,$4,$5,'Studio',4000,4000,3500,'Buyer','Fixture','London','SE1 1AA','GB','delivered',now()-interval '4 days',now()-interval '5 days','Royal Mail','TEST123')",
    [id, crypto.randomUUID(), "pi_" + id, customer, profile],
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
  if (released)
    await db.query(
      "SELECT beauty.record_financial_ledger($1,'release','product_order',$2,$3,'{}',$4)",
      [
        "product-release:" + id,
        id,
        profile,
        JSON.stringify([
          { accountCode: "professional_pending", amountPence: 3500 },
          { accountCode: "professional_available", amountPence: -3500 },
        ]),
      ],
    );
  return id;
}
const open = (who: string, id: string) =>
  as(
    who,
    "SELECT beauty.open_my_payment_complaint('order',$1,'The received item requires investigation') AS data",
    [id],
  );
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [owner, "owner"],
    [customer, "buyer"],
    [other, "other"],
    [pro, "pro"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$2||'@example.test',$2)",
      [id, name],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'professional')",
    [owner, pro],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
    [profile, pro],
  );
  await db.query(
    "INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id,charges_enabled) VALUES($1,'acct_complaint_fixture',true)",
    [profile],
  );
  await db.query(
    "SELECT beauty.sync_connect_verification('acct_complaint_fixture',true)",
  );
});
afterAll(() => db.close());
it("binds only the authenticated original buyer and deduplicates case replay", async () => {
  const id = await order();
  await expect(open("other", id)).rejects.toThrow("NOT_FOUND");
  const first = await open("buyer", id);
  expect((await open("buyer", id)).rows[0].data).toEqual(first.rows[0].data);
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.marketplace_payment_holds WHERE original_id=$1",
        [id],
      )
    ).rows,
  ).toHaveLength(1);
  expect(
    (await as("other", "SELECT beauty.payment_complaint_cases(false) AS data"))
      .rows[0].data,
  ).toEqual([]);
  expect(
    (await as("pro", "SELECT beauty.payment_complaint_cases(false) AS data"))
      .rows[0].data,
  ).toHaveLength(1);
  await expect(
    as("other", "SELECT beauty.payment_complaint_cases(true)"),
  ).rejects.toThrow("FORBIDDEN");
});
it("blocks mature and alternate releases without creating processor disputes or moving money", async () => {
  const id = await order();
  await open("buyer", id);
  const before = (
    await db.query(
      "SELECT count(*) AS n FROM beauty.financial_ledger_transactions",
    )
  ).rows[0];
  await as("pro", "SELECT beauty.release_my_mature_product_proceeds()");
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.financial_ledger_transactions WHERE event_reference=$1",
        ["product-release:" + id],
      )
    ).rows,
  ).toHaveLength(0);
  await expect(
    db.query(
      "SELECT beauty.record_financial_ledger($1,'release','product_order',$2,$3,'{}',$4)",
      [
        "alternate-release:" + id,
        id,
        profile,
        JSON.stringify([
          { accountCode: "professional_pending", amountPence: 3500 },
          { accountCode: "professional_available", amountPence: -3500 },
        ]),
      ],
    ),
  ).rejects.toThrow("PAYMENT_UNDER_REVIEW");
  expect(
    (
      await db.query(
        "SELECT count(*) AS n FROM beauty.financial_ledger_transactions",
      )
    ).rows[0],
  ).toEqual(before);
  expect(
    (await db.query("SELECT * FROM beauty.booking_disputes")).rows,
  ).toHaveLength(0);
});
it("encumbers released original proceeds and requires reasoned MFA Owner release with one audit event", async () => {
  const id = await order(true);
  const result = (await open("buyer", id)).rows[0].data as { id: string };
  expect(
    (
      await db.query<{ n: number }>(
        "SELECT beauty.professional_review_hold($1)::integer AS n",
        [profile],
      )
    ).rows[0].n,
  ).toBe(3500);
  await expect(
    as(
      "buyer",
      "SELECT beauty.owner_release_payment_hold($1,'Reviewed evidence and resolved the complaint')",
      [result.id],
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "owner",
      "SELECT beauty.owner_release_payment_hold($1,'Reviewed evidence and resolved the complaint')",
      [result.id],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("owner", "SELECT beauty.owner_release_payment_hold($1,'short')", [
      result.id,
    ]),
  ).rejects.toThrow("INVALID_REQUEST");
  await as(
    "owner",
    "SELECT beauty.owner_release_payment_hold($1,'Reviewed evidence and resolved the complaint')",
    [result.id],
  );
  await as(
    "owner",
    "SELECT beauty.owner_release_payment_hold($1,'Duplicate release must not create another audit event')",
    [result.id],
  );
  expect(
    (
      await db.query<{ n: number }>(
        "SELECT beauty.professional_review_hold($1)::integer AS n",
        [profile],
      )
    ).rows[0].n,
  ).toBe(0);
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.admin_audit_logs WHERE action='payment_hold.released' AND target_id=$1",
        [id],
      )
    ).rows,
  ).toHaveLength(1);
  expect((await open("buyer", id)).rows[0].data).toMatchObject({
    id: result.id,
    status: "released",
  });
});
it("enforces review encumbrances in the actual payout SQL while preserving unrelated funds", async () => {
  const id = await order(true);
  const result = (await open("buyer", id)).rows[0].data as { id: string };
  const available = (
    await db.query<{ n: number }>(
      "SELECT greatest(0,-sum(e.amount_pence))::integer AS n FROM beauty.financial_ledger_entries e JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id WHERE a.professional_id=$1 AND a.code='professional_available'",
      [profile],
    )
  ).rows[0].n;
  await expect(
    as("pro", "SELECT beauty.request_my_payout('standard',$1)", [available]),
  ).rejects.toThrow("INSUFFICIENT_AVAILABLE_BALANCE");
  await as("pro", "SELECT beauty.request_my_payout('standard',$1)", [100]);
  await as(
    "owner",
    "SELECT beauty.owner_release_payment_hold($1,'Complaint evidence reviewed and the hold can be released')",
    [result.id],
  );
  await as("pro", "SELECT beauty.request_my_payout('standard',$1)", [
    available - 100,
  ]);
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.financial_payouts WHERE professional_id=$1",
        [profile],
      )
    ).rows,
  ).toHaveLength(2);
});
it("binds service complaints to the captured original booking and blocks per-user and scheduled settlement", async () => {
  const service = crypto.randomUUID(),
    id = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.services(id,professional_id,name,duration_minutes,price_pence,deposit_pence) VALUES($1,$2,'Complaint service',60,4000,1000)",
    [service, profile],
  );
  await db.query(
    "INSERT INTO beauty.bookings(id,professional_id,customer_id,service_id,service_name,customer_name,professional_name,starts_at,ends_at,duration_minutes,price_pence,deposit_pence,status,hold_expires_at,completed_at) VALUES($1,$2,$3,$4,'Complaint service','Buyer','Studio',now()-interval '5 days',now()-interval '5 days'+interval '60 minutes',60,4000,1000,'completed',now()-interval '5 days',now()-interval '4 days')",
    [id, profile, customer, service],
  );
  await db.query(
    "INSERT INTO beauty.payments(booking_id,stripe_payment_intent_id,captured_pence,status) VALUES($1,$2,4000,'paid')",
    [id, "pi_" + id],
  );
  await db.query(
    "INSERT INTO beauty.financial_quotes(booking_id,service_value_pence,payable_now_pence,customer_total_pence,professional_proceeds_pence,platform_gross_revenue_pence,platform_net_revenue_pence) VALUES($1,4000,4000,4000,4000,0,0)",
    [id],
  );
  await db.query(
    "SELECT beauty.record_financial_ledger($1,'payment','booking',$2,$3,'{}',$4)",
    [
      "booking-payment:" + id,
      id,
      profile,
      JSON.stringify([
        { accountCode: "provider_clearing", amountPence: 4000 },
        { accountCode: "professional_pending", amountPence: -4000 },
      ]),
    ],
  );
  await expect(
    as(
      "other",
      "SELECT beauty.open_my_payment_complaint('booking',$1,'Appointment evidence requires an Owner investigation')",
      [id],
    ),
  ).rejects.toThrow("NOT_FOUND");
  const result = (
    await as(
      "buyer",
      "SELECT beauty.open_my_payment_complaint('booking',$1,'Appointment evidence requires an Owner investigation') AS data",
      [id],
    )
  ).rows[0].data as { id: string };
  await as("pro", "SELECT beauty.release_my_mature_booking_proceeds()");
  await db.query("SELECT beauty.run_scheduled_maintenance()");
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.financial_ledger_transactions WHERE event_reference=$1",
        ["booking-release:" + id],
      )
    ).rows,
  ).toHaveLength(0);
  await as(
    "owner",
    "SELECT beauty.owner_release_payment_hold($1,'Reviewed the service evidence and resolved the complaint')",
    [result.id],
  );
  await as("pro", "SELECT beauty.release_my_mature_booking_proceeds()");
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.financial_ledger_transactions WHERE event_reference=$1",
        ["booking-release:" + id],
      )
    ).rows,
  ).toHaveLength(1);
});
it("does not invent recovery rights against future earnings after an unattributed payout", async () => {
  const id = await order(true);
  await as("pro", "SELECT beauty.request_my_payout('standard',100)");
  await open("buyer", id);
  expect(
    (
      await db.query<{ n: number }>(
        "SELECT available_encumbrance_pence AS n FROM beauty.marketplace_payment_holds WHERE original_id=$1",
        [id],
      )
    ).rows[0].n,
  ).toBe(0);
  await db.query(
    "SELECT beauty.record_financial_ledger('unrelated-future-income','payment','booking',NULL,$1,'{}',$2)",
    [
      profile,
      JSON.stringify([
        { accountCode: "provider_clearing", amountPence: 1000 },
        { accountCode: "professional_available", amountPence: -1000 },
      ]),
    ],
  );
  expect(
    (
      await db.query<{ n: number }>(
        "SELECT beauty.professional_review_hold($1)::integer AS n",
        [profile],
      )
    ).rows[0].n,
  ).toBe(0);
  await expect(
    as("buyer", "SELECT * FROM beauty.marketplace_payment_holds"),
  ).rejects.toThrow(/permission denied/);
  await expect(
    as("buyer", "SELECT beauty.professional_review_hold($1)", [profile]),
  ).rejects.toThrow(/permission denied/);
});
it("adjudicates partial shipped refunds only through MFA Owner bound evidence and caps replay/remaining capture", async () => {
  const id = await order(),
    otherId = await order();
  const evidence = ((await open("buyer", id)).rows[0].data as { id: string })
    .id;
  const key = crypto.randomUUID();
  const sql =
    "SELECT beauty.owner_adjudicate_product_refund($1,$2,$3,$4,'Reviewed returned goods evidence and authorised this customer remedy') AS data";
  await expect(as("buyer", sql, [key, id, evidence, 1000])).rejects.toThrow(
    "FORBIDDEN",
  );
  await expect(
    as("owner", sql, [key, otherId, evidence, 1000]),
  ).rejects.toThrow("FORBIDDEN");
  await as("owner", sql, [key, id, evidence, 1000]);
  await as("owner", sql, [key, id, evidence, 1000]);
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.owner_product_refunds WHERE order_id=$1",
        [id],
      )
    ).rows,
  ).toHaveLength(1);
  await expect(as("owner", sql, [key, id, evidence, 2000])).rejects.toThrow(
    "REQUEST_CONFLICT",
  );
  await expect(
    as("owner", sql, [crypto.randomUUID(), id, evidence, 3001]),
  ).rejects.toThrow("REFUND_EXCEEDS_CAPTURE");
  await expect(
    db.query(
      "INSERT INTO beauty.product_order_refund_decisions(order_id,actor_id,previous_status,amount_pence,reason) VALUES($1,$2,'paid',4000,'Original full cancellation cannot duplicate partial remedy')",
      [id, owner],
    ),
  ).rejects.toThrow("REFUND_EXCEEDS_CAPTURE");
  await db.query(
    "SELECT beauty.record_owner_product_refund($1,'re_owner_partial',$2,1000,'succeeded')",
    [key, "pi_" + id],
  );
  await db.query(
    "SELECT beauty.record_owner_product_refund($1,'re_owner_partial',$2,1000,'succeeded')",
    [key, "pi_" + id],
  );
  const entries = (
    await db.query<{ code: string; amount_pence: number }>(
      "SELECT a.code,e.amount_pence FROM beauty.financial_ledger_transactions t JOIN beauty.financial_ledger_entries e ON e.transaction_id=t.id JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id WHERE t.event_reference=$1",
      ["owner-product-refund:" + key],
    )
  ).rows;
  expect(entries).toHaveLength(2);
  expect(entries.map((e) => e.code).sort()).toEqual([
    "platform_adjustment",
    "provider_clearing",
  ]);
});
it("binds an Owner service remedy to the actual captured booking and preserves cumulative remaining capture", async () => {
  const booking = (
    await db.query<{ id: string }>(
      "SELECT id FROM beauty.bookings WHERE service_name='Complaint service' LIMIT 1",
    )
  ).rows[0].id;
  const evidence = (
    await db.query<{ id: string }>(
      "SELECT id FROM beauty.marketplace_payment_holds WHERE original_kind='booking' AND original_id=$1",
      [booking],
    )
  ).rows[0].id;
  const key = crypto.randomUUID(),
    sql =
      "SELECT beauty.owner_adjudicate_service_refund($1,$2,$3,$4,'Reviewed actual appointment evidence and authorised this service remedy') AS data";
  await expect(
    as("buyer", sql, [key, booking, evidence, 1000]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("owner", sql, [key, booking, crypto.randomUUID(), 1000]),
  ).rejects.toThrow("FORBIDDEN");
  await as("owner", sql, [key, booking, evidence, 1000]);
  await as("owner", sql, [key, booking, evidence, 1000]);
  await db.query(
    "SELECT beauty.record_owner_service_refund($1,'re_service_adjudicated',$2,1000,'succeeded')",
    [key, "pi_" + booking],
  );
  await db.query(
    "SELECT beauty.record_owner_service_refund($1,'re_service_adjudicated',$2,1000,'succeeded')",
    [key, "pi_" + booking],
  );
  expect(
    (
      await db.query<{ amount: number }>(
        "SELECT refunded_pence AS amount FROM beauty.payments WHERE booking_id=$1",
        [booking],
      )
    ).rows[0].amount,
  ).toBe(1000);
  await expect(
    as("owner", sql, [crypto.randomUUID(), booking, evidence, 3001]),
  ).rejects.toThrow("REFUND_EXCEEDS_CAPTURE");
  await as("owner", sql, [crypto.randomUUID(), booking, evidence, 3000]);
  await expect(
    db.query(
      "INSERT INTO beauty.refund_decisions(booking_id,actor_id,reasonable_cause_accepted,refund_percent,amount_pence,reason) VALUES($1,$2,true,100,4000,'Original cancellation must not duplicate adjudicated remedy')",
      [booking, owner],
    ),
  ).rejects.toThrow("REFUND_EXCEEDS_CAPTURE");
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.financial_ledger_transactions WHERE event_reference=$1",
        ["owner-service-refund:" + key],
      )
    ).rows,
  ).toHaveLength(1);
});
it("releases the unchanged provider quote once after a platform-funded partial remedy and Owner complaint resolution", async () => {
  const service = crypto.randomUUID(),
    booking = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.services(id,professional_id,name,duration_minutes,price_pence,deposit_pence) VALUES($1,$2,'Owner remedy service',60,4000,1000)",
    [service, profile],
  );
  await db.query(
    "INSERT INTO beauty.bookings(id,professional_id,customer_id,service_id,service_name,customer_name,professional_name,starts_at,ends_at,duration_minutes,price_pence,deposit_pence,status,hold_expires_at,completed_at) VALUES($1,$2,$3,$4,'Owner remedy service','Buyer','Studio',now()-interval '5 days',now()-interval '5 days'+interval '60 minutes',60,4000,1000,'completed',now()-interval '5 days',now()-interval '4 days')",
    [booking, profile, customer, service],
  );
  await db.query(
    "INSERT INTO beauty.payments(booking_id,stripe_payment_intent_id,captured_pence,status) VALUES($1,$2,4000,'paid')",
    [booking, "pi_" + booking],
  );
  await db.query(
    "INSERT INTO beauty.financial_quotes(booking_id,service_value_pence,payable_now_pence,customer_total_pence,professional_proceeds_pence,platform_gross_revenue_pence,platform_net_revenue_pence) VALUES($1,4000,4000,4000,4000,0,0)",
    [booking],
  );
  await db.query(
    "SELECT beauty.record_financial_ledger($1,'payment','booking',$2,$3,'{}',$4)",
    [
      "booking-payment:" + booking,
      booking,
      profile,
      JSON.stringify([
        { accountCode: "provider_clearing", amountPence: 4000 },
        { accountCode: "professional_pending", amountPence: -4000 },
      ]),
    ],
  );
  const evidence = (
    (
      await as(
        "buyer",
        "SELECT beauty.open_my_payment_complaint('booking',$1,'Appointment evidence requires a reviewed customer remedy') AS data",
        [booking],
      )
    ).rows[0].data as { id: string }
  ).id;
  const key = crypto.randomUUID();
  await as(
    "owner",
    "SELECT beauty.owner_adjudicate_service_refund($1,$2,$3,1000,'Reviewed appointment evidence and fund this partial customer remedy')",
    [key, booking, evidence],
  );
  await db.query(
    "SELECT beauty.record_owner_service_refund($1,'re_provider_quote',$2,1000,'succeeded')",
    [key, "pi_" + booking],
  );
  await as("pro", "SELECT beauty.release_my_mature_booking_proceeds()");
  await db.query("SELECT beauty.run_scheduled_maintenance()");
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.financial_ledger_transactions WHERE event_reference=$1",
        ["booking-release:" + booking],
      )
    ).rows,
  ).toHaveLength(0);
  await as(
    "owner",
    "SELECT beauty.owner_release_payment_hold($1,'Evidence resolved and legitimate provider proceeds remain owed in full')",
    [evidence],
  );
  await as("pro", "SELECT beauty.release_my_mature_booking_proceeds()");
  await db.query("SELECT beauty.run_scheduled_maintenance()");
  await as("pro", "SELECT beauty.release_my_mature_booking_proceeds()");
  const entries = (
    await db.query<{ code: string; amount_pence: number }>(
      "SELECT a.code,e.amount_pence FROM beauty.financial_ledger_transactions t JOIN beauty.financial_ledger_entries e ON e.transaction_id=t.id JOIN beauty.financial_ledger_accounts a ON a.id=e.account_id WHERE t.event_reference=$1",
      ["booking-release:" + booking],
    )
  ).rows;
  expect(entries).toHaveLength(2);
  expect(
    entries.find((e) => e.code === "professional_available")?.amount_pence,
  ).toBe(-4000);
  expect(
    entries.find((e) => e.code === "professional_pending")?.amount_pence,
  ).toBe(4000);
  expect(
    (
      await db.query<{ refunded_pence: number }>(
        "SELECT refunded_pence FROM beauty.payments WHERE booking_id=$1",
        [booking],
      )
    ).rows[0].refunded_pence,
  ).toBe(1000);
});
