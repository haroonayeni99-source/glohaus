import type { ShopCollection } from "./catalogue";
import "server-only";

import type { SqlClient } from "@/modules/accounts/repository";
import type {
  ProductCategory,
  ProductInput,
  ProfessionalProduct,
  PublicProduct,
  CartOverview,
  ProductOrder,
  ShopCheckout,
} from "./domain";

export async function professionalProducts(
  db: SqlClient,
  professionalId: string,
) {
  return (
    await db.query<ProfessionalProduct>(
      `SELECT id,professional_id,image_asset_id,name,description,sku,
        price_pence,stock_quantity,publication_status,created_at,updated_at,compare_at_price_pence,category_id
       FROM beauty.products
       WHERE professional_id=$1
       ORDER BY updated_at DESC,id DESC`,
      [professionalId],
    )
  ).rows;
}

export async function saveProduct(
  db: SqlClient,
  professionalId: string,
  input: ProductInput,
  id?: string,
) {
  if (id) {
    return (
      (
        await db.query<ProfessionalProduct>(
          `UPDATE beauty.products
         SET image_asset_id=$3,name=$4,description=$5,sku=$6,price_pence=$7,
             stock_quantity=$8,publication_status=$9,updated_at=now(),
             category_id=CASE WHEN $12::boolean THEN $13::uuid ELSE category_id END,
             compare_at_price_pence=CASE WHEN $10::boolean THEN $11::integer ELSE CASE WHEN compare_at_price_pence>$7 THEN compare_at_price_pence ELSE NULL END END
         WHERE id=$1 AND professional_id=$2
         RETURNING id,professional_id,image_asset_id,name,description,sku,
           price_pence,stock_quantity,publication_status,created_at,updated_at,compare_at_price_pence,category_id`,
          [
            id,
            professionalId,
            input.imageAssetId,
            input.name,
            input.description,
            input.sku,
            input.pricePence,
            input.stockQuantity,
            input.publicationStatus,
            input.compareAtPricePence !== undefined,
            input.compareAtPricePence ?? null,
            input.categoryId !== undefined,
            input.categoryId ?? null,
          ],
        )
      ).rows[0] ?? null
    );
  }

  return (
    await db.query<ProfessionalProduct>(
      `INSERT INTO beauty.products(
         professional_id,image_asset_id,name,description,sku,price_pence,
         stock_quantity,publication_status,compare_at_price_pence,category_id
       ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id,professional_id,image_asset_id,name,description,sku,
         price_pence,stock_quantity,publication_status,created_at,updated_at,compare_at_price_pence,category_id`,
      [
        professionalId,
        input.imageAssetId,
        input.name,
        input.description,
        input.sku,
        input.pricePence,
        input.stockQuantity,
        input.publicationStatus,
        input.compareAtPricePence ?? null,
        input.categoryId ?? null,
      ],
    )
  ).rows[0];
}

export async function publicProducts(
  db: SqlClient,
  options: {
    query?: string;
    collection?: ShopCollection;
    categoryId?: string;
  } = {},
) {
  return (
    await db.query<PublicProduct>(
      `SELECT p.id,p.professional_id,p.image_asset_id,p.name,p.description,p.price_pence,
        p.in_stock,p.seller_away,p.professional_slug,p.professional_name,p.updated_at,p.created_at,p.compare_at_price_pence,p.category_id,
        coalesce(s.sold_units,0) AS sold_units,coalesce(s.recent_sold_units,0) AS recent_sold_units
       FROM beauty.public_products p
       LEFT JOIN beauty.public_product_sales s ON s.product_id=p.id
       WHERE ($1='' OR strpos(lower(p.name||' '||p.description||' '||p.professional_name),$1)>0)
         AND ($3::uuid IS NULL OR (p.category_id=$3 AND EXISTS(SELECT 1 FROM beauty.platform_categories c WHERE c.id=$3 AND c.product_enabled AND NOT c.legacy_only)))
         AND ($2<>'bestsellers' OR coalesce(s.sold_units,0)>0)
         AND ($2<>'trending' OR coalesce(s.recent_sold_units,0)>0)
         AND ($2<>'deals' OR p.compare_at_price_pence>p.price_pence)
       ORDER BY CASE WHEN $2='bestsellers' THEN coalesce(s.sold_units,0)
                     WHEN $2='trending' THEN coalesce(s.recent_sold_units,0) ELSE 0 END DESC,
                CASE WHEN $2='new' THEN p.created_at ELSE p.updated_at END DESC,p.id DESC
       LIMIT 100`,
      [
        (options.query ?? "").trim().toLowerCase(),
        options.collection ?? "",
        options.categoryId ?? null,
      ],
    )
  ).rows;
}

export async function customerCart(db: SqlClient): Promise<CartOverview> {
  const result = await db.query<{ data: CartOverview }>(
    "SELECT beauty.my_cart() AS data",
  );
  return result.rows[0]?.data ?? { items: [], totalPence: 0, itemCount: 0 };
}

export async function addCartItem(
  db: SqlClient,
  productId: string,
  quantity = 1,
): Promise<CartOverview> {
  const result = await db.query<{ data: CartOverview }>(
    "SELECT beauty.add_cart_item($1,$2) AS data",
    [productId, quantity],
  );
  return result.rows[0].data;
}

export async function setCartItem(
  db: SqlClient,
  productId: string,
  quantity: number,
): Promise<CartOverview> {
  const result = await db.query<{ data: CartOverview }>(
    "SELECT beauty.set_cart_item($1,$2) AS data",
    [productId, quantity],
  );
  return result.rows[0].data;
}

export async function clearCart(db: SqlClient): Promise<CartOverview> {
  const result = await db.query<{ data: CartOverview }>(
    "SELECT beauty.clear_cart() AS data",
  );
  return result.rows[0].data;
}

async function productOrders(
  db: SqlClient,
  column: "customer_id" | "professional_id",
  id: string,
): Promise<ProductOrder[]> {
  const result = await db.query<{
    id: string;
    professional_id: string;
    professional_name: string;
    status: ProductOrder["status"];
    subtotal_pence: number;
    delivery_pence: number;
    total_pence: number;
    recipient_name: string;
    address_line1: string;
    address_line2: string | null;
    city: string;
    postcode: string;
    country_code: string;
    tracking_carrier: string | null;
    tracking_number: string | null;
    shipped_at: Date | null;
    delivered_at: Date | null;
    fulfilment_kind: "physical" | "digital";
    created_at: Date;
    refund_amount_pence: number | null;
    refund_status: ProductOrder["refundStatus"];
    refund_reason: string | null;
    items: ProductOrder["items"];
  }>(
    `SELECT
      o.id,o.professional_id,o.professional_name,o.status,
      o.subtotal_pence,o.delivery_pence,o.total_pence,
      o.recipient_name,o.address_line1,o.address_line2,o.city,o.postcode,
      o.country_code,o.tracking_carrier,o.tracking_number,o.shipped_at,
      o.delivered_at,o.created_at,
      ${process.env.DIGITAL_PRODUCT_DELIVERY_ENABLED === "true" ? "o.fulfilment_kind" : "'physical'"} AS fulfilment_kind,
      max(refund.amount_pence) AS refund_amount_pence,
      max(refund.status) AS refund_status,
      max(refund.reason) AS refund_reason,
      coalesce(jsonb_agg(
        jsonb_build_object(
          'id',i.id,
          'productId',i.product_id,
          'productName',i.product_name,
          'imageAssetId',i.image_asset_id,
          'unitPricePence',i.unit_price_pence,
          'quantity',i.quantity,
          'lineTotalPence',i.line_total_pence
        )
        ORDER BY i.id
      ) FILTER (WHERE i.id IS NOT NULL),'[]'::jsonb) AS items
     FROM beauty.product_orders o
     LEFT JOIN beauty.product_order_refund_decisions refund ON refund.order_id=o.id
     LEFT JOIN beauty.product_order_items i ON i.order_id=o.id
     WHERE o.${column}=$1
     GROUP BY o.id
     ORDER BY o.created_at DESC,o.id DESC
     LIMIT 100`,
    [id],
  );

  return result.rows.map((row) => ({
    id: row.id,
    professionalId: row.professional_id,
    professionalName: row.professional_name,
    status: row.status,
    subtotalPence: row.subtotal_pence,
    deliveryPence: row.delivery_pence,
    totalPence: row.total_pence,
    recipientName: row.recipient_name,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    postcode: row.postcode,
    countryCode: row.country_code,
    trackingCarrier: row.tracking_carrier,
    trackingNumber: row.tracking_number,
    shippedAt: row.shipped_at,
    deliveredAt: row.delivered_at,
    fulfilmentKind: row.fulfilment_kind,
    createdAt: row.created_at,
    refundAmountPence: row.refund_amount_pence,
    refundStatus: row.refund_status,
    refundReason: row.refund_reason,
    items: row.items,
  }));
}

export function customerProductOrders(db: SqlClient, customerId: string) {
  return productOrders(db, "customer_id", customerId);
}

export function professionalProductOrders(
  db: SqlClient,
  professionalId: string,
) {
  return productOrders(db, "professional_id", professionalId);
}

export async function prepareShopCheckout(
  db: SqlClient,
): Promise<ShopCheckout> {
  const result = await db.query<{ data: ShopCheckout }>(
    "SELECT beauty.prepare_shop_checkout() AS data",
  );
  return result.rows[0].data;
}

export async function attachShopCheckoutSession(
  db: SqlClient,
  checkoutId: string,
  sessionId: string,
): Promise<ShopCheckout> {
  const result = await db.query<{ data: ShopCheckout }>(
    "SELECT beauty.attach_shop_checkout_session($1,$2) AS data",
    [checkoutId, sessionId],
  );
  return result.rows[0].data;
}

export async function releaseUnattachedShopCheckout(
  db: SqlClient,
  checkoutId: string,
) {
  await db.query("SELECT beauty.release_unattached_shop_checkout($1)", [
    checkoutId,
  ]);
}

export async function confirmProductOrderDelivery(
  db: SqlClient,
  orderId: string,
): Promise<{ id: string; status: "delivered"; deliveredAt: string }> {
  const result = await db.query<{
    data: { id: string; status: "delivered"; deliveredAt: string };
  }>("SELECT beauty.confirm_product_order_delivery($1) AS data", [orderId]);
  return result.rows[0].data;
}

export async function shopCartPayoutsReady(db: SqlClient): Promise<boolean> {
  const result = await db.query<{ ready: boolean }>(
    "SELECT beauty.shop_cart_payouts_ready() AS ready",
  );
  return result.rows[0]?.ready ?? false;
}

export async function productCategories(db: SqlClient, includeHidden = false) {
  return (
    await db.query<ProductCategory>(
      `SELECT id,name,slug,product_enabled AS active,product_sort_order AS sort_order FROM beauty.platform_categories WHERE NOT legacy_only AND ($1::boolean OR product_enabled) ORDER BY product_sort_order,name`,
      [includeHidden],
    )
  ).rows;
}
