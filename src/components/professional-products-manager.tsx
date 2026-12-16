"use client";
import { ActionLoading } from "@/components/loading-system";

import Link from "@/components/branded-link";
import { useMemo, useState } from "react";
import { ProductDescriptionHelper } from "./product-description-helper";
import type {
  ProfessionalProduct,
  ProductCategory,
} from "@/modules/shop/domain";
import { money } from "@/modules/professionals/domain";

type Asset = { id: string; alt_text: string };

type Draft = {
  id?: string;
  name: string;
  description: string;
  sku: string;
  categoryId: string;
  price: string;
  previousPrice: string;
  stock: string;
  imageAssetId: string;
  publicationStatus: "draft" | "published" | "archived";
};

const emptyDraft: Draft = {
  name: "",
  description: "",
  sku: "",
  categoryId: "",
  price: "",
  previousPrice: "",
  stock: "0",
  imageAssetId: "",
  publicationStatus: "draft",
};

export function ProfessionalProductsManager({
  initialProducts,
  assets,
  accessStatus,
  categories = [],
}: {
  initialProducts: ProfessionalProduct[];
  assets: Asset[];
  categories?: ProductCategory[];
  accessStatus: "unverified" | "pending" | "verified" | "restricted";
}) {
  const [products, setProducts] = useState(initialProducts);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const canPublish = accessStatus === "verified";

  const editing = useMemo(
    () => products.find((item) => item.id === draft.id) ?? null,
    [products, draft.id],
  );

  function edit(product: ProfessionalProduct) {
    setDraft({
      id: product.id,
      name: product.name,
      description: product.description,
      sku: product.sku || "",
      categoryId: product.category_id || "",
      price: (product.price_pence / 100).toFixed(2),
      previousPrice: product.compare_at_price_pence
        ? (product.compare_at_price_pence / 100).toFixed(2)
        : "",
      stock: String(product.stock_quantity),
      imageAssetId: product.image_asset_id || "",
      publicationStatus: product.publication_status,
    });
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const pricePence = Math.round(Number(draft.price) * 100);
    const stockQuantity = Number(draft.stock);
    const compareAtPricePence = draft.previousPrice.trim()
      ? Math.round(Number(draft.previousPrice) * 100)
      : null;
    if (
      compareAtPricePence !== null &&
      (!Number.isFinite(compareAtPricePence) ||
        compareAtPricePence <= pricePence)
    ) {
      setNotice(
        "Previous price must be higher than the current price, or leave it blank.",
      );
      return;
    }
    if (!Number.isFinite(pricePence) || pricePence < 50) {
      setNotice("Enter a valid product price of at least £0.50.");
      return;
    }
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
      setNotice("Stock must be a whole number of 0 or more.");
      return;
    }

    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(
        draft.id
          ? `/api/v1/professional/products/${draft.id}`
          : "/api/v1/professional/products",
        {
          method: draft.id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: draft.name,
            categoryId: draft.categoryId || null,
            description: draft.description,
            sku: draft.sku.trim() || null,
            pricePence,
            compareAtPricePence,
            stockQuantity,
            imageAssetId: draft.imageAssetId || null,
            publicationStatus: draft.publicationStatus,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        const code = data.error?.code;
        throw new Error(
          code === "INVALID_REQUEST"
            ? "Check the product details and try again."
            : code === "VERIFICATION_REQUIRED"
              ? "You can save this product as a draft, but identity verification is required before it can be published for customers to buy."
              : code === "PROFESSIONAL_RESTRICTED"
                ? "This professional account is currently restricted from publishing products."
                : "This product could not be saved.",
        );
      }

      const product = data.product as ProfessionalProduct;
      setProducts((current) => {
        const exists = current.some((item) => item.id === product.id);
        return exists
          ? current.map((item) => (item.id === product.id ? product : item))
          : [product, ...current];
      });
      setDraft(emptyDraft);
      setNotice("Product saved.");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "This product could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pro-products-layout">
      <section className="pro-panel pro-product-editor">
        <div
          className="pro-feature-notice"
          data-state={canPublish ? "ready" : "locked"}
        >
          <div>
            <strong>
              {canPublish
                ? "Product publishing unlocked"
                : "Draft products now. Publish after verification."}
            </strong>
            <p>
              {canPublish
                ? "Your identity is verified, so eligible products can be published to the GLOHAUS Shop."
                : accessStatus === "pending"
                  ? "Your verification is still being reviewed. Keep preparing products as drafts while you wait."
                  : accessStatus === "restricted"
                    ? "This account is currently restricted from publishing new marketplace products."
                    : "Complete identity verification before customers can see or buy your products."}
            </p>
          </div>
          {!canPublish && accessStatus !== "restricted" && (
            <Link href="/professional/profile#verification">
              {accessStatus === "pending"
                ? "View verification"
                : "Verify identity"}
            </Link>
          )}
        </div>
        <div className="pro-panel-title">
          <div>
            <p className="pro-kicker">
              {editing ? "EDIT PRODUCT" : "NEW PRODUCT"}
            </p>
            <h2>{editing ? editing.name : "Add something to your shop"}</h2>
          </div>
          {editing && (
            <button type="button" onClick={() => setDraft(emptyDraft)}>
              New product
            </button>
          )}
        </div>

        <form onSubmit={save}>
          <label>
            Product name
            <input
              value={draft.name}
              maxLength={120}
              required
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
          </label>
          <label>
            Product category
            <select
              aria-label="Product category"
              value={draft.categoryId}
              onChange={(e) =>
                setDraft((current) => ({
                  ...current,
                  categoryId: e.target.value,
                }))
              }
            >
              <option value="">Uncategorised</option>
              {categories
                .filter((c) => c.active || c.id === draft.categoryId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {!c.active ? " (hidden)" : ""}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Description
            <textarea
              value={draft.description}
              maxLength={1200}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
          </label>
          <ProductDescriptionHelper name={draft.name} onApply={description => setDraft(current => ({ ...current, description }))} />
          <div className="pro-product-grid-fields">
            <label>
              Price (£)
              <input
                value={draft.price}
                inputMode="decimal"
                placeholder="25.00"
                required
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    price: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Stock
              <input
                value={draft.stock}
                inputMode="numeric"
                required
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    stock: event.target.value,
                  }))
                }
              />
            </label>
          </div>
          <label>
            Previous selling price (£, optional)
            <input
              value={draft.previousPrice}
              inputMode="decimal"
              aria-describedby="product-offer-help"
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  previousPrice: event.target.value,
                }))
              }
            />
            <small id="product-offer-help">
              For Deals & offers, enter your genuine previous selling price.
              Leave blank when there is no offer.
            </small>
          </label>
          <label>
            SKU (optional)
            <input
              value={draft.sku}
              maxLength={80}
              onChange={(event) =>
                setDraft((current) => ({ ...current, sku: event.target.value }))
              }
            />
          </label>
          <label>
            Product image
            <select
              value={draft.imageAssetId}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  imageAssetId: event.target.value,
                }))
              }
            >
              <option value="">No image</option>
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.alt_text}
                </option>
              ))}
            </select>
          </label>
          <label>
            Visibility
            <select
              value={draft.publicationStatus}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  publicationStatus: event.target
                    .value as Draft["publicationStatus"],
                }))
              }
            >
              <option value="draft">Draft</option>
              <option value="published" disabled={!canPublish}>
                Published{canPublish ? "" : " — verification required"}
              </option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <button className="pro-pink-button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
            {busy ? "Saving…" : editing ? "Save changes" : "Create product"}
          </ActionLoading></button>
          {notice && (
            <p className="form-notice" role="status">
              {notice}
            </p>
          )}
        </form>
      </section>

      <section className="pro-panel">
        <div className="pro-panel-title">
          <h2>Your products</h2>
          <span>{products.length}</span>
        </div>
        {products.length ? (
          <div className="pro-product-list">
            {products.map((product) => (
              <button
                type="button"
                key={product.id}
                onClick={() => edit(product)}
              >
                <span>
                  <strong>{product.name}</strong>
                  <small>
                    {money(product.price_pence)} · {product.stock_quantity} in
                    stock
                  </small>
                </span>
                <span
                  className={`pro-status pro-product-${product.publication_status}`}
                >
                  {product.publication_status}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="pro-page-lead">
            No products yet. Add your first product when you are ready.
          </p>
        )}
      </section>
    </div>
  );
}
