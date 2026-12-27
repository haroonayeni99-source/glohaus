"use client";
import Link from "@/components/branded-link";
import Image from "next/image";
import { AcademyMarketplace } from "./marketplace";
import { Workspace, cash, dateLabel, type Overview } from "./shared";
import styles from "./academy.module.css";
export function PublicAcademyBrowse({
  data,
  courseId,
  trainerId,
}: {
  data: Overview;
  courseId?: string;
  trainerId?: string;
}) {
  const course = courseId
    ? data.courses.find((c) => c.id === courseId)
    : undefined;
  return (
    <main id="main" className={`${styles.shell} ${styles.marketShell}`}>
      <nav className={styles.marketTabs} aria-label="Academy sections">
        <Link
          href="/academy"
          className={styles.destination}
          aria-current={!courseId && !trainerId ? "page" : undefined}
        >
          Find Courses
        </Link>
      </nav>
      <Workspace.Provider
        value={{ data, owner: false, busy: false, save: async () => false }}
      >
        {course ? (
          <section className={styles.courseDetail}>
            <Link href="/academy">Back to courses</Link>
            <h1>{course.title}</h1>
            {course.image_url && (
              <Image
                src={course.image_url}
                width={1100}
                height={600}
                alt={course.title}
                style={{ width: "100%", height: "auto" }}
                unoptimized
              />
            )}
            <p>{course.description}</p>
            {course.photos?.length ? (
              <div className={styles.portfolio}>
                {course.photos.map((photo) => (
                  <figure key={photo.id}>
                    <Image
                      src={photo.url}
                      alt={photo.alt_text}
                      width={500}
                      height={330}
                      unoptimized
                    />
                    <figcaption>
                      {photo.kind === "certificate"
                        ? "Certificate presentation"
                        : photo.kind === "demonstration"
                          ? "Course demonstration"
                          : "Class photo"}
                    </figcaption>
                    <Link
                      href={`/contact?topic=Privacy%20complaint&reference=Academy%20photo%20${photo.id}`}
                    >
                      Request photo removal
                    </Link>
                  </figure>
                ))}
              </div>
            ) : null}
            <p>
              {course.venue} ·{" "}
              <time dateTime={course.starts_at}>
                {dateLabel(course.starts_at)}
              </time>
            </p>
            <strong>{cash(course.price_pence)}</strong>
            <p>
              {course.qualification === "accredited"
                ? `Accredited · ${course.accreditation}`
                : "Attendance only · No accredited qualification"}
            </p>
            <Link href={`/academy/trainers/${course.trainer_id}`}>
              Meet {course.trainer_name}
            </Link>
            <section aria-label="Trainer learner reviews">
              <h2>Reviews of this trainer’s courses</h2>
              {data.reviews.filter((r) => r.trainer_id === course.trainer_id)
                .length ? (
                data.reviews
                  .filter((r) => r.trainer_id === course.trainer_id)
                  .map((r, i) => (
                    <article key={i}>
                      <p>{r.rating}/5 · Verified learner</p>
                      <p>{r.course_title}</p>
                      <p>{r.body}</p>
                      {r.teaching_rating && (
                        <p>Teaching: {r.teaching_rating}/5</p>
                      )}
                      {r.value_rating && <p>Value: {r.value_rating}/5</p>}
                      {r.response_body && (
                        <blockquote>
                          Trainer response: {r.response_body}
                        </blockquote>
                      )}
                    </article>
                  ))
              ) : (
                <p>No learner reviews yet.</p>
              )}
            </section>
            <p>Enrolment is not currently open.</p>
          </section>
        ) : (
          <AcademyMarketplace trainerId={trainerId} />
        )}
      </Workspace.Provider>
    </main>
  );
}
