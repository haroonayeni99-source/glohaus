import type { Course } from "./shared";
import { dateLabel } from "./shared";
import { trainingFormats } from "@/modules/academy/marketplace";
/** Receives only the explicit public catalogue projection, never raw evidence. */
export function CourseInformation({ course }: { course: Course }) {
  const sessions = course.sessions?.length
    ? course.sessions
    : [{ starts_at: course.starts_at, ends_at: course.ends_at }];
  return (
    <details>
      <summary>Course programme, instructor and requirements</summary>
      {(course.level || course.format) && (
        <p>
          {[
            course.level,
            trainingFormats[course.format as keyof typeof trainingFormats],
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {course.learning_outcomes && (
        <section>
          <h2>What you will learn</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{course.learning_outcomes}</p>
        </section>
      )}
      {course.requirements && (
        <section>
          <h2>Essential requirements</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{course.requirements}</p>
        </section>
      )}
      <section>
        <h2>Programme sessions</h2>
        <ol>
          {sessions.map((session, i) => (
            <li key={session.starts_at + ":" + i}>
              <time dateTime={session.starts_at}>
                {dateLabel(session.starts_at)}
              </time>
              {" – "}
              <time dateTime={session.ends_at}>
                {dateLabel(session.ends_at)}
              </time>{" "}
              UK time
            </li>
          ))}
        </ol>
      </section>
      {course.instructor && (
        <section>
          <h2>Your instructor</h2>
          <h3>{course.instructor.name}</h3>
          {course.instructor.biography && (
            <p style={{ whiteSpace: "pre-wrap" }}>
              {course.instructor.biography}
            </p>
          )}
          {course.instructor.verified_qualifications && (
            <p>
              Verified qualifications ·{" "}
              {course.instructor.verified_qualifications}
            </p>
          )}
        </section>
      )}
      {course.cancellation_terms && (
        <section>
          <h2>Cancellation terms</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{course.cancellation_terms}</p>
        </section>
      )}
    </details>
  );
}
