"use client";
import { useState } from "react";
import type { LearnerReview } from "@/modules/academy/reviews";
export function AcademyReviewModeration({
  records,
}: {
  records: (LearnerReview & { title: string })[];
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <a href="/admin#support">Review reports in the support inbox</a>
      <p role="status">{message}</p>
      {records.length ? (
        records.map((r) => (
          <article
            key={r.booking_id}
            id={r.public_id ? `review-${r.public_id}` : undefined}
          >
            <h2>{r.title}</h2>
            <p>
              {r.rating}/5 · {r.moderation_status}
            </p>
            <p>{r.body}</p>
            {r.public_id && (
              <p>Report reference: Academy review {r.public_id}</p>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const v = new FormData(e.currentTarget);
                setBusy(true);
                try {
                  const response = await fetch("/api/v1/academy/reviews", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "moderateReview",
                      booking_id: r.booking_id,
                      status: v.get("status"),
                      reason: v.get("reason"),
                    }),
                  });
                  setMessage(
                    response.ok
                      ? "Decision recorded. Refresh to see current status."
                      : "Decision could not be saved.",
                  );
                } catch {
                  setMessage("Decision could not be confirmed.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Decision
                <select name="status" defaultValue={r.moderation_status}>
                  <option value="visible">Visible</option>
                  <option value="hidden">Hidden</option>
                </select>
              </label>
              <label>
                Explanation
                <textarea
                  name="reason"
                  required
                  minLength={5}
                  maxLength={500}
                />
              </label>
              <button disabled={busy}>Record decision</button>
            </form>
          </article>
        ))
      ) : (
        <p>No learner reviews yet.</p>
      )}
    </>
  );
}
