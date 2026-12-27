"use client";
import { useState } from "react";
import { AcademyPhotos, PublicCoursePhotos } from "./photos";
import { AcademyMarketplace } from "./marketplace";
import { AcademyCustomisation } from "./customisation";
import { TrainerPayments } from "./connect";
import Link from "@/components/branded-link";
import {
  academyCategories,
  agreementVersion,
  learnerTerms,
  trainerTerms,
} from "@/modules/academy/contract";
import {
  CourseFacts,
  Reason,
  Submit,
  cash,
  dateLabel,
  useAcademy,
  type Course,
  type Overview,
} from "./shared";
import styles from "./academy.module.css";

function Terms({ text }: { text: string }) {
  return (
    <>
      <p>{text}</p>
      <label>
        <input type="checkbox" required />I agree to these terms (
        {agreementVersion}).
      </label>
    </>
  );
}
export function Discovery({
  courseId,
  trainerId,
  referral,
  initialQuery,
  courseLinks,
}: {
  courseId?: string | null;
  trainerId?: string | null;
  referral?: string | null;
  initialQuery?: string;
  courseLinks?: boolean;
}) {
  if (!courseId)
    return (
      <AcademyMarketplace initialQuery={initialQuery} trainerId={trainerId} />
    );
  return (
    <CourseDiscovery
      courseId={courseId}
      trainerId={trainerId}
      referral={referral}
      initialQuery={initialQuery}
      courseLinks={courseLinks}
    />
  );
}
function CourseDiscovery({
  courseId,
  trainerId,
  referral,
  courseLinks,
}: {
  courseId?: string | null;
  trainerId?: string | null;
  referral?: string | null;
  initialQuery?: string;
  courseLinks?: boolean;
}) {
  const { data, preview } = useAcademy();
  const matches = data.courses.filter(
    (c) =>
      c.status === "published" &&
      (!trainerId || c.trainer_id === trainerId) &&
      c.id === courseId,
  );
  const Heading = preview ? "h2" : "h1";
  return (
    <section className={styles.courseDetail}>
      <Link href="/academy">Back to courses</Link>
      <Heading>{matches[0]?.title ?? "Course unavailable"}</Heading>
      {!matches.length && <p>No courses match your search.</p>}
      <div className={styles.grid}>
        {matches.map((c) => {
          const reviews = data.reviews.filter((r) => r.course_id === c.id);
          const reserved = data.bookings.some(
            (b) =>
              b.course_id === c.id &&
              b.learner_id === data.userId &&
              b.status !== "cancelled",
          );
          const due = new Date(Date.parse(c.starts_at) - 86400000);
          return (
            <article key={c.id}>
              <CourseFacts course={c} hideTitle />
              <PublicCoursePhotos photos={c.photos} />
              {courseLinks && (
                <Link href={`/academy/trainers/${c.trainer_id}`}>
                  View trainer
                </Link>
              )}
              {courseLinks && !courseId && (
                <Link href={`/academy/courses/${c.id}`}>
                  View course details
                </Link>
              )}
              {!!reviews.length && (
                <details>
                  <summary>Learner reviews ({reviews.length})</summary>
                  {reviews.map((r, i) => (
                    <p key={i}>
                      {r.rating}/5 · {r.body}
                    </p>
                  ))}
                </details>
              )}
              {c.trainer_id === data.userId ? (
                <p>You teach this course.</p>
              ) : reserved ? (
                <p>See your booking under Bookings.</p>
              ) : c.available > 0 &&
                !preview &&
                data.paymentsEnabled !== true ? (
                <p>Paid reservations are currently unavailable.</p>
              ) : c.available > 0 ? (
                <details>
                  <summary>Reserve a place</summary>
                  <Submit
                    label="Reserve and view booking"
                    build={(v) => ({
                      action: "book",
                      id: c.id,
                      payment_option: v.option as "full" | "deposit" | "klarna",
                      agreement: agreementVersion,
                      ...(courseId === c.id && referral
                        ? { share_code: referral }
                        : {}),
                    })}
                  >
                    <label>
                      Payment option
                      <select name="option" required>
                        <option value="full">
                          Pay in full · {cash(c.price_pence)}
                        </option>
                        {data.klarnaEnabled && (
                          <option value="klarna">
                            Klarna · Subject to eligibility
                          </option>
                        )}
                        {!!c.deposit_pence && due > new Date() && (
                          <option value="deposit">
                            Deposit · {cash(c.deposit_pence)}
                          </option>
                        )}
                      </select>
                    </label>
                    {!!c.deposit_pence && due > new Date() && (
                      <p>
                        If paying a deposit, the remaining{" "}
                        {cash(c.price_pence - c.deposit_pence)} is due by{" "}
                        {dateLabel(due.toISOString())} (UK).
                      </p>
                    )}
                    <Terms text={learnerTerms} />
                    <small>
                      Complete payment through GLOHAUS after reserving to
                      confirm your place.
                    </small>
                  </Submit>
                </details>
              ) : (
                <p>Fully booked</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function localDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function sessionValues(values: Record<string, string>) {
  const count = Number(values.sessionCount);
  const sessions = Array.from({ length: count }, (_, i) => ({
    starts_at: new Date(values[`sessionStart${i}`]).toISOString(),
    ends_at: new Date(values[`sessionEnd${i}`]).toISOString(),
  }));
  return {
    sessions,
    starts_at: sessions[0].starts_at,
    ends_at: sessions[count - 1].ends_at,
  };
}
function SessionFields({ course }: { course?: Course }) {
  const initial = course?.sessions ?? [
    { starts_at: course?.starts_at ?? "", ends_at: course?.ends_at ?? "" },
  ];
  const [count, setCount] = useState(initial.length);
  return (
    <section>
      <h4>Course sessions</h4>
      <p>
        Enter each session in date order. One booking covers the whole
        programme.
      </p>
      <input type="hidden" name="sessionCount" value={count} />
      {Array.from({ length: count }, (_, i) => (
        <div className={styles.filters} key={i}>
          <label>
            Session {i + 1} start (device time)
            <input
              required
              type="datetime-local"
              name={`sessionStart${i}`}
              defaultValue={localDate(initial[i]?.starts_at)}
            />
          </label>
          <label>
            Session {i + 1} end (device time)
            <input
              required
              type="datetime-local"
              name={`sessionEnd${i}`}
              defaultValue={localDate(initial[i]?.ends_at)}
            />
          </label>
        </div>
      ))}
      <button
        type="button"
        disabled={count >= 30}
        onClick={() => setCount(count + 1)}
      >
        Add session
      </button>
      {count > 1 && (
        <button type="button" onClick={() => setCount(count - 1)}>
          Remove last session
        </button>
      )}
    </section>
  );
}
function Editor({ course: c }: { course?: Course }) {
  const [certificateType, setCertificateType] = useState(
    c?.qualification ?? "attendance",
  );
  const accredited = certificateType === "accredited";
  return (
    <details>
      <summary>{c ? "Edit draft" : "Create a course"}</summary>
      <Submit
        label="Save for review"
        build={(v) => ({
          action: "save",
          ...(c ? { id: c.id } : {}),
          title: v.title,
          description: v.description,
          category: v.category as (typeof academyCategories)[number],
          qualification: certificateType,
          accreditation: v.accreditation || null,
          ...sessionValues(v),
          venue: v.venue,
          level: v.level as
            "Beginner" | "Intermediate" | "Advanced" | "All levels",
          format: v.format as "in_person" | "online" | "blended",
          learning_outcomes: v.learning_outcomes,
          requirements: v.requirements,
          cancellation_terms: v.cancellation_terms,
          image_url: v.image_url || null,
          demonstration_url: v.demonstration_url || null,
          instructor_id: v.instructor_id || null,
          capacity: Number(v.capacity),
          price_pence: Math.round(Number(v.price) * 100),
          deposit_pence: v.deposit ? Math.round(Number(v.deposit) * 100) : null,
        })}
      >
        <label>
          Level
          <select required name="level" defaultValue={c?.level ?? "Beginner"}>
            {["Beginner", "Intermediate", "Advanced", "All levels"].map(
              (value) => (
                <option key={value}>{value}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Format
          <select
            required
            name="format"
            defaultValue={c?.format ?? "in_person"}
          >
            <option value="in_person">In person</option>
            <option value="online">Online</option>
            <option value="blended">Blended</option>
          </select>
        </label>
        <label>
          What learners will learn
          <textarea
            required
            name="learning_outcomes"
            minLength={10}
            maxLength={2000}
            defaultValue={c?.learning_outcomes}
          />
        </label>
        <label>
          Essential requirements
          <textarea
            required
            name="requirements"
            minLength={5}
            maxLength={1000}
            defaultValue={c?.requirements}
          />
        </label>
        <label>
          Cancellation terms
          <textarea
            required
            name="cancellation_terms"
            minLength={10}
            maxLength={1500}
            defaultValue={c?.cancellation_terms}
          />
        </label>
        <InstructorSelect current={c?.instructor_id} />
        <label>
          Course image URL
          <input
            name="image_url"
            type="url"
            maxLength={1000}
            defaultValue={c?.image_url ?? ""}
            placeholder="https://"
          />
        </label>
        <label>
          Course demonstration video URL
          <input
            name="demonstration_url"
            type="url"
            maxLength={1000}
            defaultValue={c?.demonstration_url ?? ""}
            placeholder="https://"
          />
        </label>
        <label>
          Title
          <input
            required
            name="title"
            minLength={3}
            maxLength={120}
            defaultValue={c?.title}
          />
        </label>
        <label>
          Category
          <select required name="category" defaultValue={c?.category}>
            {academyCategories.map((cat) => (
              <option key={cat}>{cat}</option>
            ))}
          </select>
        </label>
        <label>
          What learners will cover
          <textarea
            required
            name="description"
            minLength={10}
            maxLength={2000}
            defaultValue={c?.description}
          />
        </label>
        <label>
          Qualification
          <select
            value={certificateType}
            onChange={(e) =>
              setCertificateType(e.target.value as typeof certificateType)
            }
          >
            <option value="attendance">Attendance certificate</option>
            <option value="completion">Completion certificate</option>
            <option value="none">No certificate</option>
            <option value="accredited">Accredited qualification</option>
          </select>
        </label>
        {accredited && (
          <label>
            Awarding body and accreditation reference
            <input
              required
              name="accreditation"
              maxLength={300}
              defaultValue={c?.accreditation ?? ""}
            />
          </label>
        )}
        <label>
          Venue
          <input
            name="venue"
            required
            minLength={3}
            maxLength={250}
            defaultValue={c?.venue}
          />
        </label>
        <small>
          Enter dates in your device’s local time. Course listings use UK time.
        </small>
        <SessionFields course={c} />
        <label>
          Places
          <input
            name="capacity"
            type="number"
            min={1}
            max={500}
            required
            defaultValue={c?.capacity}
          />
        </label>
        <label>
          Full price (£)
          <input
            name="price"
            type="number"
            min="0.01"
            step="0.01"
            required
            defaultValue={c && c.price_pence / 100}
          />
        </label>
        <label>
          Optional deposit (£)
          <input
            name="deposit"
            type="number"
            min="0.01"
            step="0.01"
            defaultValue={c?.deposit_pence ? c.deposit_pence / 100 : ""}
          />
        </label>
      </Submit>
    </details>
  );
}

function InstructorSelect({ current }: { current?: string | null }) {
  const { data } = useAcademy();
  const partner =
    data.trainers.find((t) => t.user_id === data.userId)?.kind === "partner";
  if (!partner) return null;
  return (
    <label>
      Instructor
      <select name="instructor_id" required defaultValue={current ?? ""}>
        <option value="" disabled>
          Choose a verified instructor
        </option>
        {data.instructors
          ?.filter((i) => i.status === "verified")
          .map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
      </select>
    </label>
  );
}
function Reschedule({ course: c }: { course: Course }) {
  return (
    <details>
      <summary>Change course dates</summary>
      <Submit
        label="Save new dates and notify learners"
        build={(v) => ({
          action: "reschedule",
          id: c.id,
          revision: c.revision,
          ...sessionValues(v),
          reason: v.reason,
        })}
      >
        <p>
          Check the new dates with your learners. Existing paid bookings stay
          pending for earnings release, unpaid reservations are cancelled, and
          learners keep their cancellation and refund rights.
        </p>
        <SessionFields course={c} />
        <Reason />
      </Submit>
    </details>
  );
}
function InstructorEditor({
  instructor,
}: {
  instructor?: NonNullable<Overview["instructors"]>[number];
}) {
  return (
    <details>
      <summary>
        {instructor ? `Edit ${instructor.name}` : "Add an instructor"}
      </summary>
      {instructor && (
        <p>
          Changes require verification before linked courses appear in discovery
          again.
        </p>
      )}
      <Submit
        label="Submit instructor for verification"
        build={(v) => ({
          action: "saveInstructor",
          ...(instructor ? { id: instructor.id } : {}),
          name: v.name,
          biography: v.biography,
          evidence: v.evidence,
        })}
      >
        <label>
          Instructor name
          <input
            required
            name="name"
            minLength={2}
            maxLength={120}
            defaultValue={instructor?.name}
          />
        </label>
        <label>
          Instructor biography
          <textarea
            name="biography"
            maxLength={2000}
            defaultValue={instructor?.biography}
          />
        </label>
        <label>
          Verification references
          <textarea
            required
            name="evidence"
            minLength={5}
            maxLength={500}
            defaultValue={instructor?.evidence}
          />
        </label>
      </Submit>
    </details>
  );
}
export function Teaching() {
  const { preview, data } = useAcademy();
  const trainer = data.trainers.find((t) => t.user_id === data.userId);
  return (
    <section>
      <h2>
        {trainer?.status === "verified"
          ? "Manage Courses"
          : trainer && trainer.status !== "rejected"
            ? "Application status"
            : "Become a Trainer"}
      </h2>
      <p>Academy participation is optional.</p>
      {trainer?.status === "pending" && (
        <p role="status">
          Your application is awaiting review. We will confirm the outcome
          before you can publish courses.
        </p>
      )}
      {trainer && (
        <p>
          {trainer.name} · {trainer.status}
          {trainer.verified_until &&
            " · Verification expiry " +
              dateLabel(trainer.verified_until) +
              " (UK)"}
        </p>
      )}
      {(!trainer || trainer.status === "rejected") && (
        <article>
          <h3>Apply to teach</h3>
          <Submit
            label="Submit application"
            build={(v) => ({
              action: "apply",
              kind: v.kind as "trainer" | "partner",
              name: v.name,
              evidence: v.evidence,
              agreement: agreementVersion,
            })}
          >
            <label>
              Application type
              <select name="kind">
                <option value="trainer">Independent trainer</option>
                {data.partnersEnabled && (
                  <option value="partner">Academy partner</option>
                )}
              </select>
            </label>
            <label>
              Trainer or academy name
              <input required name="name" minLength={2} maxLength={120} />
            </label>
            <label>
              Qualification and insurance references
              <textarea
                name="evidence"
                required
                minLength={5}
                maxLength={500}
              />
            </label>
            <small>
              Use references only. Keep identity documents and student details
              private. Every application requires review.
            </small>
            <Terms text={trainerTerms} />
          </Submit>
        </article>
      )}
      {trainer?.status === "verified" && trainer.kind === "partner" && (
        <section>
          <h3>Your instructors</h3>
          {data.instructors
            ?.filter((i) => i.organisation_id === data.userId)
            .map((i) => (
              <article key={i.id}>
                <p>
                  {i.name} · {i.status}
                </p>
                <InstructorEditor instructor={i} />
              </article>
            ))}
          <InstructorEditor />
        </section>
      )}
      {trainer?.status === "verified" && (
        <AcademyCustomisation trainer={trainer} />
      )}
      {trainer?.status === "verified" && <TrainerPayments />}
      {trainer?.status === "verified" && (
        <article>
          <Editor />
        </article>
      )}
      <div className={styles.grid}>
        {data.courses
          .filter((c) => c.trainer_id === data.userId)
          .map((c) => (
            <article key={c.id + "-" + c.revision}>
              <strong>{c.status}</strong>
              <CourseFacts course={c} />
              <AcademyPhotos courseId={c.id} preview={preview} />
              {c.status === "draft" && <Editor course={c} />}
              {c.status === "published" && <Reschedule course={c} />}
              {c.status === "published" && c.share_code && (
                <label>
                  Trainer booking link
                  <input
                    readOnly
                    onFocus={(e) => e.currentTarget.select()}
                    value={
                      window.location.origin +
                      "/academy?" +
                      new URLSearchParams({ course: c.id, ref: c.share_code })
                    }
                  />
                </label>
              )}
              {c.status !== "cancelled" && (
                <details>
                  <summary>Cancel course</summary>
                  <Submit
                    label="Confirm course cancellation"
                    build={(v) => ({
                      action: "cancelCourse",
                      id: c.id,
                      reason: v.reason,
                    })}
                  >
                    <Reason />
                  </Submit>
                </details>
              )}
            </article>
          ))}
      </div>
    </section>
  );
}
