import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase(),
  user = crypto.randomUUID(),
  other = crypto.randomUUID(),
  pro = crypto.randomUUID();
async function as(
  auth: string,
  sql: string,
  args: unknown[] = [],
  mfa = false,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [auth, String(mfa)],
    );
    return tx.query<{
      data: {
        id: string;
        payout_id: string;
        attributed_pence: number;
        requested_pence: number;
      };
    }>(sql, args);
  });
}
async function release(kind: "booking" | "product_order", amount: number) {
  const id = crypto.randomUUID();
  if (kind === "product_order")
    await db.query(
      "INSERT INTO beauty.product_orders(id,checkout_reference,provider_payment_intent_id,customer_id,professional_id,professional_name,subtotal_pence,total_pence,professional_proceeds_pence,recipient_name,address_line1,city,postcode,country_code,status,shipped_at,delivered_at,tracking_carrier,tracking_number) VALUES($1,$2,$3,$4,$5,'Studio',$6,$6,$6,'Buyer','Fixture','London','SE1 1AA','GB','delivered',now()-interval '4 days',now()-interval '3 days','Royal Mail','TEST123')",
      [id, crypto.randomUUID(), "pi_" + id, other, pro, amount],
    );
  await db.query(
    "SELECT beauty.record_financial_ledger($1,'payment',$2,$3,$4,'{}',$5)",
    [
      "payment:" + id,
      kind,
      id,
      pro,
      JSON.stringify([
        { accountCode: "provider_clearing", amountPence: amount },
        { accountCode: "professional_pending", amountPence: -amount },
      ]),
    ],
  );
  const result = await db.query<{ id: string }>(
    "SELECT beauty.record_financial_ledger($1,'release',$2,$3,$4,'{}',$5) AS id",
    [
      "release:" + id,
      kind,
      id,
      pro,
      JSON.stringify([
        { accountCode: "professional_pending", amountPence: amount },
        { accountCode: "professional_available", amountPence: -amount },
      ]),
    ],
  );
  return { original: id, journal: result.rows[0].id };
}
async function payout(amount: number) {
  return (
    await as(
      "allocation-pro",
      "SELECT beauty.request_my_payout_once('standard',$1,$2,$3) AS data",
      [amount, crypto.randomUUID(), crypto.randomUUID()],
    )
  ).rows[0].data.id;
}
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, auth] of [
    [user, "allocation-pro"],
    [other, "other"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$2||'@example.test',$2)",
      [id, auth],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'professional')",
    [user],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
    [pro, user],
  );
  await db.query(
    "INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id,charges_enabled) VALUES($1,'acct_allocation',true)",
    [pro],
  );
  await db.query(
    "SELECT beauty.sync_connect_verification('acct_allocation',true)",
  );
});
afterAll(() => db.close());
it("allocates only released immutable source journals, replays once and blocks cross-account mutation", async () => {
  const source = await release("booking", 4000);
  const id = await payout(1000);
  const manifest = (
    await as(
      "allocation-pro",
      "SELECT beauty.allocate_my_payout_sources($1) AS data",
      [id],
    )
  ).rows[0].data;
  expect(manifest.attributed_pence).toBe(1000);
  expect(
    (
      await as(
        "allocation-pro",
        "SELECT beauty.allocate_my_payout_sources($1) AS data",
        [id],
      )
    ).rows[0].data,
  ).toEqual(manifest);
  const entries = (
    await db.query(
      "SELECT * FROM beauty.marketplace_payout_allocations WHERE payout_id=$1",
      [id],
    )
  ).rows;
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({
    marketplace: "service",
    original_id: source.original,
    release_transaction_id: source.journal,
    amount_pence: 1000,
  });
  await expect(
    as("other", "SELECT beauty.allocate_my_payout_sources($1)", [id]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("allocation-pro", "DELETE FROM beauty.marketplace_payout_allocations"),
  ).rejects.toThrow(/permission denied/);
});
it("never assigns an ambiguous historical pooled debit by equal amount", async () => {
  await release("booking", 2000);
  const historic = await payout(1000);
  const next = await payout(1000);
  const result = (
    await as(
      "allocation-pro",
      "SELECT beauty.allocate_my_payout_sources($1) AS data",
      [next],
    )
  ).rows[0].data;
  expect(result.attributed_pence).toBe(0);
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.financial_payout_allocation_manifests WHERE payout_id=$1",
        [historic],
      )
    ).rows,
  ).toHaveLength(0);
});
it("leaves bank membership unconfirmed without exact provider identity and protects Owner report", async () => {
  await expect(
    as("allocation-pro", "SELECT beauty.owner_payout_source_reconciliation()"),
  ).rejects.toThrow("FORBIDDEN");
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [other],
  );
  const report = await as(
    "other",
    "SELECT beauty.owner_payout_source_reconciliation() AS data",
    [],
    true,
  );
  expect(
    (report.rows[0].data as unknown as { bank_status: string }[]).every(
      (row) => row.bank_status === "unconfirmed",
    ),
  ).toBe(true);
});
it("uses only fresh provable sources after an ambiguous legacy pool and never overallocates them", async () => {
  const fresh = await release("booking", 2000);
  const first = await payout(700);
  await as(
    "allocation-pro",
    "SELECT beauty.allocate_my_payout_sources($1) AS data",
    [first],
  );
  const second = await payout(700);
  await as(
    "allocation-pro",
    "SELECT beauty.allocate_my_payout_sources($1) AS data",
    [second],
  );
  const allocated = (
    await db.query<{ total: number }>(
      "SELECT sum(amount_pence)::integer AS total FROM beauty.marketplace_payout_allocations WHERE release_transaction_id=$1",
      [fresh.journal],
    )
  ).rows[0].total;
  expect(allocated).toBe(1400);
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.marketplace_payout_allocations WHERE payout_id=$1",
        [second],
      )
    ).rows[0],
  ).toMatchObject({ original_id: fresh.original, amount_pence: 700 });
});

it("allocates product and service release identities together without inventing bank membership", async () => {
  const product = await release("product_order", 1000);
  const id = await payout(1600);
  const result = (
    await as(
      "allocation-pro",
      "SELECT beauty.allocate_my_payout_sources($1) AS data",
      [id],
    )
  ).rows[0].data;
  expect(result.attributed_pence).toBe(1600);
  const sources = (
    await db.query(
      "SELECT * FROM beauty.marketplace_payout_allocations WHERE payout_id=$1",
      [id],
    )
  ).rows;
  expect(sources).toHaveLength(2);
  expect(
    sources.find(
      (s) => (s as { marketplace: string }).marketplace === "product",
    ),
  ).toMatchObject({
    original_id: product.original,
    release_transaction_id: product.journal,
    amount_pence: 1000,
  });
});
it("binds Academy allocation to the exact approved transfer and verified canonical bank record", async () => {
  const course = crypto.randomUUID(),
    booking = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Trainer','Verified fixture references','verified',now()+interval '30 days','academy-draft-1')",
    [user],
  );
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Bank source fixture','A supervised training session','Braiding','attendance',now()-interval '72 hours',now()-interval '70 hours','London',4,10000,'published')",
    [course, user],
  );
  await db.query(
    "INSERT INTO beauty.academy_bookings(id,course_id,trainer_id,learner_id,payment_option,source,agreement,status,attendance,completion_evidence) VALUES($1,$2,$3,$4,'full','platform','academy-draft-1','completed','attended','Verified synthetic completion evidence')",
    [booking, course, user, other],
  );
  await db.query(
    "UPDATE beauty.academy_finance SET paid=gross,approved_at=now(),destination='acct_allocation',transfer_id='tr_source_academy',transfer_amount_pence=gross-fee WHERE booking_id=$1",
    [booking],
  );
  await expect(
    db.query(
      "SELECT beauty.academy_bank_result($1,'acct_forged','tr_source_academy','po_source_academy','paid','automatic_membership')",
      [booking],
    ),
  ).rejects.toThrow("BANK_ATTRIBUTION_MISMATCH");
  await db.query(
    "SELECT beauty.academy_bank_result($1,'acct_allocation','tr_source_academy','po_source_academy','paid','automatic_membership')",
    [booking],
  );
  await db.query(
    "SELECT beauty.academy_bank_result($1,'acct_allocation','tr_source_academy','po_source_academy','paid','automatic_membership')",
    [booking],
  );
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.marketplace_payout_allocations WHERE payout_kind='academy' AND payout_id=$1",
        [booking],
      )
    ).rows,
  ).toHaveLength(1);
  const report = (
    await as(
      "other",
      "SELECT beauty.owner_payout_source_reconciliation() AS data",
      [],
      true,
    )
  ).rows[0].data as unknown as {
    kind: string;
    payout_id: string;
    attribution: string;
    bank_status: string;
  }[];
  expect(
    report.find((r) => r.kind === "academy" && r.payout_id === booking),
  ).toMatchObject({ attribution: "confirmed", bank_status: "paid" });
  await expect(
    db.query(
      "SELECT beauty.academy_bank_result($1,'acct_allocation','tr_source_academy','po_different','paid','automatic_membership')",
      [booking],
    ),
  ).rejects.toThrow("BANK_ATTRIBUTION_REVIEW");
});
it("reuses a source only after the actual cancellation journal restores the full requested funds", async () => {
  const fresh = await release("booking", 1000);
  const first = await payout(1000);
  await as(
    "allocation-pro",
    "SELECT beauty.allocate_my_payout_sources($1) AS data",
    [first],
  );
  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_payment_worker");
    await tx.query("SELECT beauty.cancel_requested_payout($1)", [first]);
  });
  const next = await payout(1000);
  await as(
    "allocation-pro",
    "SELECT beauty.allocate_my_payout_sources($1) AS data",
    [next],
  );
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.marketplace_payout_allocations WHERE payout_id=$1",
        [next],
      )
    ).rows,
  ).toHaveLength(1);
  expect(
    (
      await db.query(
        "SELECT * FROM beauty.marketplace_payout_allocations WHERE payout_id=$1",
        [next],
      )
    ).rows[0],
  ).toMatchObject({ original_id: fresh.original, amount_pence: 1000 });
});
