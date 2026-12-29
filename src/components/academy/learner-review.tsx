"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { LearnerReview } from "@/modules/academy/reviews";
export function LearnerReviewForm({
  bookingId,
  review,
}: {
  bookingId: string;
  review?: LearnerReview;
}) {
  const router = useRouter();
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <details>
      <summary>{review ? "Edit your review" : "Review your course"}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget,
            v = new FormData(form);
          setBusy(true);
          setMessage("");
          try {
            const result = await fetch("/api/v1/academy/reviews", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "review",
                booking_id: bookingId,
                rating: Number(v.get("rating")),
                body: v.get("body"),
                teaching_rating: v.get("teaching")
                  ? Number(v.get("teaching"))
                  : null,
                value_rating: v.get("value") ? Number(v.get("value")) : null,
              }),
            });
            setMessage(
              result.ok
                ? "Review saved. Thank you for sharing your experience."
                : "Review could not be saved. Check that the course is completed and try again.",
            );
            if (result.ok) router.refresh();
          } catch {
            setMessage("Review could not be confirmed. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Overall rating
          <select name="rating" required defaultValue={review?.rating ?? 5}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n}/5
              </option>
            ))}
          </select>
        </label>
        <label>
          Your experience
          <textarea
            name="body"
            required
            minLength={3}
            maxLength={500}
            defaultValue={review?.body}
          />
        </label>
        <p>
          Your review is public. Avoid personal contact details or other
          learners’ information.
        </p>
        {(["teaching", "value"] as const).map((key) => (
          <label key={key}>
            {key === "teaching" ? "Teaching" : "Value"} (optional)
            <select
              name={key}
              defaultValue={
                (key === "teaching"
                  ? review?.teaching_rating
                  : review?.value_rating) ?? ""
              }
            >
              <option value="">Not rated</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n}/5
                </option>
              ))}
            </select>
          </label>
        ))}
        <button disabled={busy}>{busy ? "Saving…" : "Save review"}</button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
