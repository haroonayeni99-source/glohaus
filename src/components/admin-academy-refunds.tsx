"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export type AcademyRefundCase = {
  bookingId: string;
  caseId: string;
  title: string;
  reason: string;
  status: string;
  refundablePence: number;
  approvedPence: number | null;
};
export function AdminAcademyRefunds({
  cases,
  enabled,
}: {
  cases: AcademyRefundCase[];
  enabled: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  return (
    <>
      <p>
        Delegated refunds are limited to £50 cumulatively per original booking
        and £150 per admin per UK day across payment types. Excess authority
        requires the Owner. Processor eligibility and recovery checks still
        apply.
      </p>
      {!enabled && (
        <p>
          Processing is not activated. These records are available for review.
        </p>
      )}
      <p role="status">{message}</p>
      {cases.length ? (
        cases.map((c) => (
          <article key={c.caseId}>
            <h2>{c.title}</h2>
            <p>
              {c.status} · Booking {c.bookingId}
            </p>
            <p>{c.reason}</p>
            <p>Currently refundable: £{(c.refundablePence / 100).toFixed(2)}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy || !enabled) return;
                const v = new FormData(e.currentTarget);
                setBusy(true);
                try {
                  const response = await fetch(
                    "/api/v1/admin/academy-refunds",
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        bookingId: c.bookingId,
                        amountPence: Math.round(Number(v.get("amount")) * 100),
                        reason: v.get("reason"),
                      }),
                    },
                  );
                  setMessage(
                    response.ok
                      ? "Refund processing recorded. Refresh to review the confirmed outcome."
                      : response.status === 409
                        ? "Owner approval is required or this record changed. No additional refund was authorised."
                        : "The outcome could not be confirmed. Review the record before retrying.",
                  );
                  if (response.ok) router.refresh();
                } catch {
                  setMessage(
                    "The outcome could not be confirmed. Review the record before retrying.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Refund amount (£)
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  max={
                    c.status === "approved"
                      ? (c.approvedPence ?? 0) / 100
                      : c.refundablePence / 100
                  }
                  step="0.01"
                  defaultValue={
                    c.status === "approved"
                      ? (c.approvedPence ?? 0) / 100
                      : undefined
                  }
                  readOnly={c.status === "approved"}
                  required
                />
              </label>
              <label>
                Explanation
                <textarea
                  name="reason"
                  minLength={10}
                  maxLength={500}
                  required
                />
              </label>
              <button disabled={busy || !enabled}>
                {c.status === "approved"
                  ? "Retry approved operation safely"
                  : "Authorise and process refund"}
              </button>
            </form>
          </article>
        ))
      ) : (
        <p>No open Academy refund cases.</p>
      )}
    </>
  );
}
