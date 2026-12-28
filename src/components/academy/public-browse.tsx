"use client";
import { CourseInformation } from "./course-information";
import { PublicReviews } from "./public-reviews";
import { certificateLabel } from "@/modules/academy/certificate-label";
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
              {certificateLabel(course.qualification, course.accreditation)}
            </p>
            <Link href={`/academy/trainers/${course.trainer_id}`}>
              Meet {course.trainer_name}
            </Link>
            <CourseInformation course={course} />
            <PublicReviews
              reviews={data.reviews.filter(
                (r) => r.trainer_id === course.trainer_id,
              )}
            />
            <p>Enrolment is not currently open.</p>
          </section>
        ) : (
          <>
            <AcademyMarketplace trainerId={trainerId} />
            {trainerId && (
              <PublicReviews
                reviews={data.reviews.filter((r) => r.trainer_id === trainerId)}
              />
            )}
          </>
        )}
      </Workspace.Provider>
    </main>
  );
}
