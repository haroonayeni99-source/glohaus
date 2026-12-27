"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export type AdminReviewCourse = {
  id: string;
  trainer_name: string;
  title: string;
  description: string;
  category: string;
  qualification: string;
  accreditation: string | null;
  starts_at: string;
  status: string;
  revision: number;
  learning_outcomes: string;
  requirements: string;
  cancellation_terms: string;
};
export function AdminCourseReview({
  courses,
}: {
  courses: AdminReviewCourse[];
}) {
  const [query, setQuery] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <>
      <p>
        Publication retains trainer, instructor, category, recognition, schedule
        and revision checks. External recognition is reviewed separately.
      </p>
      <label>
        Search courses
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p role="status">{message}</p>
      {courses
        .filter((c) =>
          [c.title, c.trainer_name, c.id, c.status].some((v) =>
            v.toLowerCase().includes(query.toLowerCase()),
          ),
        )
        .map((c) => (
          <article key={c.id}>
            <h2>{c.title}</h2>
            <p>
              {c.trainer_name} · {c.status} · {c.category}
            </p>
            <p>{c.description}</p>
            <p>
              {c.qualification} {c.accreditation}
            </p>
            <p>{c.learning_outcomes}</p>
            <p>{c.requirements}</p>
            <p>{c.cancellation_terms}</p>
            {c.status === "draft" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (busy) return;
                  const v = new FormData(e.currentTarget);
                  setBusy(true);
                  try {
                    const r = await fetch("/api/v1/admin/courses", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: c.id,
                        revision: c.revision,
                        reason: v.get("reason"),
                        checks: v.get("checks") === "on",
                      }),
                    });
                    setMessage(
                      r.ok
                        ? "Course published."
                        : "Could not publish. Check current approval, evidence, course revision and release requirements.",
                    );
                    if (r.ok) router.refresh();
                  } catch {
                    setMessage(
                      "Could not confirm publication. Refresh before retrying.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  Required explanation
                  <textarea
                    name="reason"
                    required
                    minLength={10}
                    maxLength={500}
                  />
                </label>
                <label>
                  <input type="checkbox" name="checks" required />I reviewed the
                  submitted course and applicable safety evidence.
                </label>
                <button disabled={busy}>Publish course</button>
              </form>
            )}
          </article>
        ))}
      {!courses.length && <p>No courses available for your review.</p>}
    </>
  );
}
