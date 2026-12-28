import { reviewSummary } from "@/modules/academy/reviews";
import { ReviewReport } from "./review-followup";
import type { Overview } from "./shared";
export function PublicReviews({ reviews }: { reviews: Overview["reviews"] }) {
  const summary = reviewSummary(reviews);
  return (
    <section aria-label="Trainer learner reviews">
      <h2>Reviews of this trainer’s courses</h2>
      {summary.overall.count ? (
        <>
          <p>
            {summary.overall.average?.toFixed(1)}/5 from {summary.overall.count}{" "}
            verified learner{" "}
            {summary.overall.count === 1 ? "review" : "reviews"} across this
            trainer’s courses.
          </p>
          {summary.teaching.count > 0 && (
            <p>
              Teaching: {summary.teaching.average?.toFixed(1)}/5 (
              {summary.teaching.count} ratings)
            </p>
          )}
          {summary.value.count > 0 && (
            <p>
              Value: {summary.value.average?.toFixed(1)}/5 (
              {summary.value.count} ratings)
            </p>
          )}
          {reviews.map((r, i) => (
            <article key={r.id ?? i}>
              <p>{r.rating}/5 · Verified learner</p>
              <p>{r.course_title}</p>
              <p>{r.body}</p>
              {r.teaching_rating && <p>Teaching: {r.teaching_rating}/5</p>}
              {r.value_rating && <p>Value: {r.value_rating}/5</p>}
              {r.response_body && (
                <blockquote>Trainer response: {r.response_body}</blockquote>
              )}
              {r.id && <ReviewReport id={r.id} />}
            </article>
          ))}
        </>
      ) : (
        <p>No learner reviews yet.</p>
      )}
    </section>
  );
}
