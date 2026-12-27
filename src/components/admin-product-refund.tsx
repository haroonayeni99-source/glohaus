"use client";
import { useState } from "react";
export function AdminProductRefund({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const v = new FormData(e.currentTarget);
        setBusy(true);
        try {
          const r = await fetch("/api/v1/admin/product-refunds", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId, reason: v.get("reason") }),
          });
          const result = await r.json();
          setMessage(
            r.ok
              ? "Refund decision recorded. Refresh to check its payment status."
              : result.error?.code === "REFUND_RECONCILIATION_REQUIRED"
                ? "This queued refund needs reconciliation against Stripe before retrying."
                : result.error?.code === "OWNER_REFUND_APPROVAL_REQUIRED"
                  ? "This refund needs Owner approval. Nothing was refunded."
                  : "Could not confirm the refund. Refresh before trying again.",
          );
        } catch {
          setMessage(
            "Could not confirm the refund. Refresh before trying again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        Full refund of an eligible unshipped order. Your cumulative transaction
        and daily authority limits apply.
      </p>
      <label>
        Explanation
        <textarea name="reason" required minLength={10} maxLength={500} />
      </label>
      <button disabled={busy}>
        {busy ? "Processing…" : "Authorise full refund"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
