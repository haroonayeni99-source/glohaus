"use client";

import Image from "next/image";
import Link from "@/components/branded-link";
import { PackageCheck, Truck } from "lucide-react";
import { useState } from "react";
import type { ProductOrder } from "@/modules/shop/domain";
import { ProductOrderReplyHelper } from "./product-order-reply-helper";

function money(pence: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

function statusLabel(status: ProductOrder["status"]) {
  return status.replace("_", " ");
}

function trackingUrl(carrier: string | null, trackingNumber: string | null) {
  if (!carrier || !trackingNumber) return null;
  const code = encodeURIComponent(trackingNumber.trim());
  const name = carrier.trim().toLowerCase();
  if (name.includes("royal mail"))
    return `https://www.royalmail.com/track-your-item#/tracking-results/${code}`;
  if (name.includes("parcelforce"))
    return `https://www.parcelforce.com/track-trace?trackNumber=${code}`;
  if (name.includes("dpd")) return `https://track.dpd.co.uk/parcels/${code}`;
  if (name.includes("evri") || name.includes("hermes"))
    return `https://www.evri.com/track/parcel/${code}`;
  if (name.includes("yodel")) return `https://www.yodel.co.uk/track/${code}`;
  if (name.includes("ups")) return `https://www.ups.com/track?tracknum=${code}`;
  if (name.includes("fedex"))
    return `https://www.fedex.com/fedextrack/?trknbr=${code}`;
  if (name.includes("dhl"))
    return `https://www.dhl.com/gb-en/home/tracking.html?tracking-id=${code}`;
  return null;
}

export function ProductOrderList({
  initialOrders,
  mode,
}: {
  initialOrders: ProductOrder[];
  mode: "customer" | "professional";
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [shippingOrder, setShippingOrder] = useState<string | null>(null);
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [refundOrder, setRefundOrder] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [notice, setNotice] = useState("");

  async function confirmDelivery(id: string) {
    setBusyId(id);
    setNotice("");
    try {
      const response = await fetch(`/api/v1/account/orders/${id}/delivery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error?.code === "INVALID_REQUEST"
            ? "This order cannot be confirmed as delivered yet."
            : "Delivery could not be confirmed.",
        );
      setOrders((current) =>
        current.map((order) =>
          order.id === id
            ? {
                ...order,
                status: "delivered",
                deliveredAt: data.order.deliveredAt,
              }
            : order,
        ),
      );
      setNotice(
        "Delivery confirmed. Professional proceeds remain protected for 48 hours before becoming available.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Delivery could not be confirmed.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function refundUnshippedOrder(id: string) {
    const reason = refundReason.trim();
    if (reason.length < 5 || busyId) return;
    setBusyId(id);
    setNotice("");
    try {
      const response = await fetch("/api/v1/professional/orders/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: id, reason }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error?.code === "INVALID_REQUEST"
            ? "This order can no longer be refunded from this screen."
            : "The refund could not be started. Please try again.",
        );

      setOrders((current) =>
        current.map((order) =>
          order.id === id ? { ...order, status: "refund_pending" } : order,
        ),
      );
      setRefundOrder(null);
      setRefundReason("");
      setNotice(
        "Refund started. The customer payment status will update after Stripe confirms the refund.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "The refund could not be started.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function advance(id: string, status: "processing" | "shipped") {
    setBusyId(id);
    setNotice("");
    try {
      const response = await fetch(`/api/v1/professional/orders/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          carrier: status === "shipped" ? carrier : null,
          trackingNumber: status === "shipped" ? tracking : null,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error?.code === "INVALID_REQUEST"
            ? "Check the fulfilment details and try again."
            : "This order could not be updated.",
        );

      setOrders((current) =>
        current.map((order) =>
          order.id === id
            ? {
                ...order,
                status: data.order.status,
                trackingCarrier: data.order.trackingCarrier,
                trackingNumber: data.order.trackingNumber,
                shippedAt: data.order.shippedAt,
              }
            : order,
        ),
      );
      setShippingOrder(null);
      setCarrier("");
      setTracking("");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "This order could not be updated.",
      );
    } finally {
      setBusyId(null);
    }
  }

  if (!orders.length)
    return (
      <section className="product-orders-empty">
        <PackageCheck size={30} aria-hidden />
        <h2>No shop orders yet.</h2>
        <p>
          {mode === "customer"
            ? "Your GLOHAUS Shop purchases will appear here after you complete an order."
            : "Customer Shop orders will appear here after a paid order is confirmed."}
        </p>
        {mode === "customer" ? (
          <Link href="/shop">Browse Shop</Link>
        ) : (
          <Link href="/professional/products">Manage Shop / Products</Link>
        )}
      </section>
    );

  return (
    <div className="product-order-list">
      {orders.map((order) => (
        <article className="product-order-card" key={order.id}>
          <header>
            <div>
              <small>
                {new Intl.DateTimeFormat("en-GB", {
                  dateStyle: "medium",
                  timeZone: "Europe/London",
                }).format(new Date(order.createdAt))}
              </small>
              <h2>{order.professionalName}</h2>
            </div>
            <span className={`product-order-status status-${order.status}`}>
              {statusLabel(order.status)}
            </span>
          </header>

          <div className="product-order-items">
            {order.items.map((item) => (
              <div key={item.id}>
                <span className="product-order-thumb">
                  {item.imageAssetId ? (
                    <Image
                      fill
                      unoptimized
                      sizes="56px"
                      src={`/api/media/${item.imageAssetId}`}
                      alt={item.productName}
                    />
                  ) : (
                    <PackageCheck size={18} aria-hidden />
                  )}
                </span>
                <span>
                  <strong>{item.productName}</strong>
                  <small>
                    {item.quantity} × {money(item.unitPricePence)}
                  </small>
                </span>
                <strong>{money(item.lineTotalPence)}</strong>
              </div>
            ))}
          </div>

          {order.fulfilmentKind === "digital" ? (
            <p>
              Private digital PDF purchase. Download through Your digital
              purchases.
            </p>
          ) : (
            <div className="product-order-address">
              <strong>Delivery</strong>
              <span>{order.recipientName}</span>
              <span>{order.addressLine1}</span>
              {order.addressLine2 && <span>{order.addressLine2}</span>}
              <span>
                {order.city} · {order.postcode} · {order.countryCode}
              </span>
            </div>
          )}

          {(order.refundStatus ||
            order.status === "refund_pending" ||
            order.status === "refunded") && (
            <div className="product-order-refund">
              <strong>
                {order.status === "refunded" ||
                order.refundStatus === "succeeded"
                  ? "Refund completed"
                  : order.refundStatus === "failed"
                    ? "Refund needs attention"
                    : "Refund in progress"}
              </strong>
              <span>
                {order.refundAmountPence
                  ? `${money(order.refundAmountPence)} customer refund`
                  : "Customer refund"}
                {order.refundReason ? ` · ${order.refundReason}` : ""}
              </span>
              {mode === "customer" && (
                <small>
                  {order.status === "refunded"
                    ? "The refund has been confirmed by the payment provider. Your bank may still take time to show it."
                    : "GLOHAUS is waiting for the payment provider to finish processing this refund."}
                </small>
              )}
            </div>
          )}

          {(order.trackingCarrier || order.trackingNumber) && (
            <div className="product-order-tracking">
              <Truck size={17} aria-hidden />
              <span>
                <strong>{order.trackingCarrier}</strong>
                <small>{order.trackingNumber}</small>
                {order.shippedAt && (
                  <small>
                    Shipped{" "}
                    {new Intl.DateTimeFormat("en-GB", {
                      dateStyle: "medium",
                      timeZone: "Europe/London",
                    }).format(new Date(order.shippedAt))}
                  </small>
                )}
              </span>
              {trackingUrl(order.trackingCarrier, order.trackingNumber) && (
                <a
                  href={trackingUrl(
                    order.trackingCarrier,
                    order.trackingNumber,
                  )!}
                  target="_blank"
                  rel="noreferrer"
                >
                  Track parcel
                </a>
              )}
            </div>
          )}

          {mode === "professional" && order.fulfilmentKind !== "digital" && (
            <ProductOrderReplyHelper order={order} />
          )}
          <footer>
            <div>
              <span>Products</span>
              <strong>{money(order.subtotalPence)}</strong>
              <span>Delivery</span>
              <strong>{money(order.deliveryPence)}</strong>
              <span>Total</span>
              <strong>{money(order.totalPence)}</strong>
            </div>

            {mode === "customer" && order.status === "shipped" && (
              <div className="product-order-actions">
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void confirmDelivery(order.id)}
                >
                  Confirm delivery
                </button>
              </div>
            )}

            {mode === "professional" &&
              order.fulfilmentKind !== "digital" &&
              (order.status === "paid" || order.status === "processing") && (
                <div className="product-order-actions">
                  {order.status === "paid" && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void advance(order.id, "processing")}
                    >
                      Mark processing
                    </button>
                  )}
                  {refundOrder === order.id ? (
                    <div className="shipping-fields product-refund-fields">
                      <input
                        aria-label="Refund reason"
                        placeholder="Reason for cancelling and refunding"
                        value={refundReason}
                        maxLength={500}
                        onChange={(event) =>
                          setRefundReason(event.target.value)
                        }
                      />
                      <button
                        type="button"
                        disabled={
                          busyId !== null || refundReason.trim().length < 5
                        }
                        onClick={() => void refundUnshippedOrder(order.id)}
                      >
                        Confirm full refund
                      </button>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => {
                          setRefundOrder(null);
                          setRefundReason("");
                        }}
                      >
                        Keep order
                      </button>
                    </div>
                  ) : shippingOrder === order.id ? (
                    <div className="shipping-fields">
                      <p className="form-help">
                        Tracking is required before an order can be marked as
                        shipped.
                      </p>
                      <input
                        aria-label="Shipping carrier"
                        placeholder="Carrier (required)"
                        value={carrier}
                        list="glohaus-carriers"
                        onChange={(event) => setCarrier(event.target.value)}
                      />
                      <datalist id="glohaus-carriers">
                        <option value="Royal Mail" />
                        <option value="Parcelforce" />
                        <option value="DPD" />
                        <option value="Evri" />
                        <option value="Yodel" />
                        <option value="UPS" />
                        <option value="FedEx" />
                        <option value="DHL" />
                      </datalist>
                      <input
                        aria-label="Tracking number"
                        placeholder="Tracking number (required)"
                        value={tracking}
                        onChange={(event) => setTracking(event.target.value)}
                      />
                      <button
                        type="button"
                        disabled={
                          busyId !== null ||
                          carrier.trim().length < 2 ||
                          tracking.trim().length < 3
                        }
                        onClick={() => void advance(order.id, "shipped")}
                      >
                        Confirm shipped with tracking
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => setShippingOrder(order.id)}
                      >
                        Add tracking & ship
                      </button>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => {
                          setRefundOrder(order.id);
                          setRefundReason("");
                        }}
                      >
                        Cancel & refund
                      </button>
                    </>
                  )}
                </div>
              )}
          </footer>
        </article>
      ))}
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
