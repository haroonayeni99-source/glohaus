"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TrainerReview } from "@/modules/academy/reviews";
function ReviewChange({
  action,
  id,
  initial = "",
}: {
  action: "respondReview" | "reportReview";
  id: string;
  initial?: string;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const value = String(
          new FormData(event.currentTarget).get("body") ?? "",
        );
        setBusy(true);
        try {
          const response = await fetch("/api/v1/academy/reviews", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              action === "respondReview"
                ? { action, booking_id: id, body: value }
                : { action, review_id: id, reason: value },
            ),
          });
          if (!response.ok) {
            setMessage(
              response.status === 401
                ? "Sign in to your account before submitting."
                : "This could not be saved. Check your access and try again.",
            );
            return;
          }
          setMessage(
            action === "reportReview"
              ? "Report received by the support team for review."
              : "Response saved.",
          );
          router.refresh();
        } catch {
          setMessage(
            "We could not confirm this change. Refresh before trying again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {action === "respondReview"
          ? "Your public response"
          : "Why are you reporting this review?"}
        <textarea
          name="body"
          required
          minLength={action === "respondReview" ? 3 : 20}
          maxLength={1000}
          defaultValue={initial}
        />
      </label>
      {action === "reportReview" && (
        <p>
          Sign in to report. Your account contact details and explanation are
          shared privately with the support team. Do not include sensitive
          personal information.
        </p>
      )}
      <button disabled={busy}>
        {busy
          ? "Saving…"
          : action === "respondReview"
            ? "Save response"
            : "Send report"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
export function ReviewReport({ id }: { id: string }) {
  return (
    <details>
      <summary>Report review</summary>
      <ReviewChange action="reportReview" id={id} />
    </details>
  );
}
export function TrainerReviews({ reviews }: { reviews: TrainerReview[] }) {
  return (
    <>
      {reviews.length ? (
        reviews.map((r) => (
          <article key={r.booking_id}>
            <h2>{r.title}</h2>
            <p>
              {r.rating}/5 ·{" "}
              {r.moderation_status === "hidden"
                ? "Hidden by moderation"
                : "Visible review"}
            </p>
            <p>{r.body}</p>
            <ReviewChange
              action="respondReview"
              id={r.booking_id}
              initial={r.response_body ?? ""}
            />
          </article>
        ))
      ) : (
        <p>No learner reviews yet.</p>
      )}
    </>
  );
}
