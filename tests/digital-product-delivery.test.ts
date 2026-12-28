import { createTestDatabase, applyTestMigrations } from "./test-database";
import { afterAll, beforeAll, expect, it } from "vitest";
import { enrolAccount, type SqlClient } from "@/modules/accounts/repository";
import { updateProfile } from "@/modules/professionals/repository";
import {
  addCartItem,
  attachShopCheckoutSession,
  prepareShopCheckout,
  saveProduct,
} from "@/modules/shop/repository";

const db = await createTestDatabase();
let customerId: string;
let professionalId: string;

async function asUser<T>(
  authId: string,
  work: (sql: SqlClient) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true)", [authId]);
    return work(tx);
  });
}

async function asPaymentWorker<T>(
  work: (sql: SqlClient) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_payment_worker");
    return work(tx);
  });
}

beforeAll(async () => {
  await applyTestMigrations(db);

  const pro = await asUser("checkout-pro", (sql) =>
    enrolAccount(
      sql,
      {
        authId: "checkout-pro",
        email: "checkout-pro@example.test",
        displayName: "Checkout Studio",
        secondFactorAge: null,
      },
      "professional",
    ),
  );
  professionalId = pro.professionalId!;

  await asUser("checkout-pro", (sql) =>
    updateProfile(sql, professionalId, {
      slug: "checkout-studio",
      businessName: "Checkout Studio",
      bio: "Secure checkout test professional.",
      city: "London",
      category: "Hair",
      publicationStatus: "published",
    }),
  );

  const customer = await asUser("checkout-customer", (sql) =>
    enrolAccount(
      sql,
      {
        authId: "checkout-customer",
        email: "checkout-customer@example.test",
        displayName: "Checkout Customer",
        secondFactorAge: null,
      },
      "customer",
    ),
  );
  customerId = customer.id;

  await (
    await asUser("checkout-pro", (sql) =>
      saveProduct(sql, professionalId, {
        name: "Checkout Oil",
        description: "Secure checkout test item.",
        sku: "CHECKOUT-001",
        pricePence: 2000,
        stockQuantity: 5,
        imageAssetId: null,
        publicationStatus: "published",
      }),
    )
  ).id;

  await asUser("checkout-pro", (sql) =>
    sql.query(
      "INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id) VALUES($1,$2)",
      [professionalId, "acct_checkout_test"],
    ),
  );

  await db.query(
    `INSERT INTO beauty.financial_fee_rules(
      transaction_kind,category_key,fee_payer,percentage_basis_points,
      fixed_fee_pence,minimum_fee_pence,minimum_transaction_pence,
      processing_cost_payer,created_by_user_id
    ) VALUES('product',NULL,'professional',1000,0,0,1,'platform',$1)`,
    [customerId],
  );
});

afterAll(() => db.close());
it("binds immutable digital delivery to the original paid buyer", async () => {
  const p = await asUser("checkout-pro", (sql) =>
    saveProduct(sql, professionalId, {
      name: "Workbook",
      description: "Private PDF workbook",
      sku: "PDF1",
      pricePence: 2000,
      stockQuantity: 5,
      imageAssetId: null,
      publicationStatus: "draft",
    }),
  );
  const file = (
    await asUser("checkout-pro", (sql) =>
      sql.query<{ id: string }>(
        "SELECT beauty.attach_my_digital_product($1,$2,'book.pdf',100) AS id",
        [p.id, `digital-products/${p.id}/${crypto.randomUUID()}.pdf`],
      ),
    )
  ).rows[0].id;
  await db.query(
    "UPDATE beauty.products SET publication_status='published' WHERE id=$1",
    [p.id],
  );
  await asPaymentWorker((sql) =>
    sql.query("SELECT beauty.sync_connect_account('acct_checkout_test',true)"),
  );
  await asUser("checkout-customer", (sql) => addCartItem(sql, p.id, 1));
  const c = await asUser("checkout-customer", (sql) =>
    prepareShopCheckout(sql),
  );
  await asUser("checkout-customer", (sql) =>
    attachShopCheckoutSession(sql, c.id, "cs_digital"),
  );
  await asPaymentWorker((sql) =>
    sql.query(
      "SELECT beauty.apply_shop_checkout_payment($1,$2,$3,$4,$5,$6,$7::jsonb)",
      [
        "evt_digital",
        c.id,
        "cs_digital",
        "pi_digital",
        2000,
        "gbp",
        JSON.stringify({ name: "Buyer" }),
      ],
    ),
  );
  const item = (
    await db.query<{ id: string; order_id: string }>(
      "SELECT i.id,i.order_id FROM beauty.product_order_items i JOIN beauty.product_orders o ON o.id=i.order_id WHERE o.checkout_reference=$1",
      [c.id],
    )
  ).rows[0];
  expect(item).toBeTruthy();
  expect(
    (
      await asUser("checkout-pro", (sql) =>
        sql.query<{ data: unknown }>(
          "SELECT beauty.my_digital_delivery($1) AS data",
          [item.id],
        ),
      )
    ).rows[0].data,
  ).toBeNull();
  expect(
    (
      await asUser("checkout-customer", (sql) =>
        sql.query<{ data: { fileId: string } }>(
          "SELECT beauty.my_digital_delivery($1) AS data",
          [item.id],
        ),
      )
    ).rows[0].data.fileId,
  ).toBe(file);
  await expect(
    asUser("checkout-customer", (sql) =>
      sql.query("SELECT beauty.record_digital_delivery($1,$2,$3)", [
        item.id,
        customerId,
        file,
      ]),
    ),
  ).rejects.toThrow();
  await asPaymentWorker((sql) =>
    sql.query("SELECT beauty.record_digital_delivery($1,$2,$3)", [
      item.id,
      customerId,
      file,
    ]),
  );
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.product_orders WHERE id=$1",
        [item.order_id],
      )
    ).rows[0].status,
  ).toBe("delivered");
  const anchor = (
    await db.query(
      "SELECT digital_verified_access_at FROM beauty.product_orders WHERE id=$1",
      [item.order_id],
    )
  ).rows[0];
  await asPaymentWorker((sql) =>
    sql.query("SELECT beauty.record_digital_delivery($1,$2,$3)", [
      item.id,
      customerId,
      file,
    ]),
  );
  expect(
    (
      await db.query(
        "SELECT digital_verified_access_at FROM beauty.product_orders WHERE id=$1",
        [item.order_id],
      )
    ).rows[0],
  ).toEqual(anchor);
  expect(
    (
      await db.query<{ ok: boolean }>(
        "SELECT beauty.product_release_eligible($1) AS ok",
        [item.order_id],
      )
    ).rows[0].ok,
  ).toBe(false);
  await db.query(
    "UPDATE beauty.product_orders SET status='refund_pending' WHERE id=$1",
    [item.order_id],
  );
  expect(
    (
      await asUser("checkout-customer", (sql) =>
        sql.query<{ data: unknown }>(
          "SELECT beauty.my_digital_delivery($1) AS data",
          [item.id],
        ),
      )
    ).rows[0].data,
  ).toBeNull();
  await expect(
    asPaymentWorker((sql) =>
      sql.query("SELECT beauty.record_digital_delivery($1,$2,$3)", [
        item.id,
        customerId,
        file,
      ]),
    ),
  ).rejects.toThrow("FORBIDDEN");
});
