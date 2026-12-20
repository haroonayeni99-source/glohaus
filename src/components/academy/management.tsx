"use client";
import { useState } from "react";
import {
  ACADEMY_CATEGORIES,
  filterAcademyCategories,
} from "@/modules/academy/catalogue";
import {
  CourseFacts,
  Reason,
  Submit,
  useAcademy,
  dateLabel,
  cash,
  type Booking,
} from "./shared";
import styles from "./academy.module.css";

export function Catalogue() {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("");
  const matches = filterAcademyCategories(category, query);
  return (
    <section>
      <h2>Initial training catalogue</h2>
      <p>
        Draft subjects only. Each trainer, venue and syllabus needs individual
        review. Invasive treatments and higher-risk practical training are
        excluded.
      </p>
      <div className={styles.filters}>
        <label>
          Search topics
          <input
            type="search"
            maxLength={80}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {ACADEMY_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!matches.length && <p>No topics match these filters.</p>}
      <div className={styles.grid}>
        {matches.map((c) => (
          <article key={c.id}>
            <h3>{c.label}</h3>
            <p>{c.scope}</p>
            <ul>
              {c.topics.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

function Verify({ id }: { id: string }) {
  const [decision, setDecision] = useState<
    "verified" | "suspended" | "rejected"
  >("verified");
  return (
    <Submit
      label="Record decision"
      build={(v) => ({
        action: "verify",
        id,
        status: decision,
        verified_until: v.until ? new Date(v.until).toISOString() : null,
        checks: !!v.checks,
        reason: v.reason,
      })}
    >
      <label>
        Decision
        <select
          value={decision}
          onChange={(e) => setDecision(e.target.value as typeof decision)}
        >
          <option value="verified">Verify</option>
          <option value="rejected">Reject</option>
          <option value="suspended">Suspend</option>
        </select>
      </label>
      {decision === "verified" && (
        <>
          <label>
            Verification expires (device time)
            <input type="datetime-local" required name="until" />
          </label>
          <label>
            <input type="checkbox" required name="checks" />I checked identity,
            age, competence, qualifications, insurance and safeguarding
            evidence.
          </label>
        </>
      )}
      <Reason />
    </Submit>
  );
}
export function Moderation() {
  const { data } = useAcademy();
  return (
    <>
      <section>
        <h2>Trainer and partner applications</h2>
        {!data.trainers.length && <p>No applications yet.</p>}
        <div className={styles.grid}>
          {data.trainers.map((t) => (
            <article key={t.user_id}>
              <strong>
                {t.kind} · {t.status}
              </strong>
              <h3>{t.name}</h3>
              <small>{t.user_id}</small>
              <p>{t.evidence}</p>
              {t.verified_until && (
                <p>Verification expires {dateLabel(t.verified_until)} (UK)</p>
              )}
              {t.user_id !== data.userId && (
                <details>
                  <summary>Review evidence</summary>
                  <Verify id={t.user_id} />
                </details>
              )}
            </article>
          ))}
        </div>
      </section>
      <section>
        <h2>Course review</h2>
        {!data.courses.length && <p>No submissions yet.</p>}
        <div className={styles.grid}>
          {data.courses.map((c) => (
            <article key={c.id + "-" + c.revision}>
              <strong>
                {c.status} · Version {c.revision}
              </strong>
              <CourseFacts course={c} />
              {c.status === "draft" && c.trainer_id !== data.userId && (
                <Submit
                  label="Approve and publish course"
                  build={(v) => ({
                    action: "publish",
                    id: c.id,
                    revision: c.revision,
                    checks: true,
                    reason: v.reason,
                  })}
                >
                  <label>
                    <input required type="checkbox" />I checked the approved
                    subject, syllabus, practical restrictions, trainer, venue
                    licence, insurance, safety and qualification claims.
                  </label>
                  <Reason />
                </Submit>
              )}
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

function LearnerActions({
  booking: b,
  before,
}: {
  booking: Booking;
  before: boolean;
}) {
  const { data, preview } = useAcademy();
  const cases = data.cases.filter((item) => item.booking_id === b.id);
  const kinds = ["refund", "dispute"].filter(
    (kind) => !cases.some((item) => item.kind === kind),
  );
  return (
    <>
      {((b.status === "pending" && before) ||
        (b.status === "confirmed" &&
          b.payment_option === "deposit" &&
          Number(b.payment?.balancePence) > 0)) && (preview || data.paymentsEnabled === true ? (
        <Submit
          label={b.status === "pending" ? "Continue to payment" : "Pay balance"}
          build={() => ({ action: "checkout", bookingId: b.id })}
        />
      ) : <p>Online payment is currently unavailable.</p>)}
      {before && ["pending", "confirmed"].includes(b.status) && (
        <details>
          <summary>Cancel booking</summary>
          <Submit
            label="Confirm cancellation"
            build={(v) => ({ action: "cancel", id: b.id, reason: v.reason })}
          >
            <p>Any refund is subject to review.</p>
            <Reason />
          </Submit>
        </details>
      )}
      {b.attendance === "attended" &&
        !data.reviews.some((r) => r.booking_id === b.id) && (
          <details>
            <summary>Review this course</summary>
            <Submit
              label="Publish review"
              build={(v) => ({
                action: "review",
                id: b.id,
                rating: Number(v.rating),
                body: v.body,
              })}
            >
              <label>
                Rating out of five
                <input type="number" required name="rating" min={1} max={5} />
              </label>
              <label>
                Public review
                <textarea required minLength={3} maxLength={500} name="body" />
              </label>
            </Submit>
          </details>
        )}
      {!!kinds.length &&
        ["confirmed", "cancelled", "completed"].includes(b.status) && (
          <details>
            <summary>Get help with this booking</summary>
            <Submit
              label="Send for review"
              build={(v) => ({
                action: "case",
                id: b.id,
                kind: v.kind as "refund" | "dispute",
                reason: v.reason,
              })}
            >
              <label>
                Request
                <select name="kind">
                  {kinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind === "refund"
                        ? "Request a refund"
                        : "Raise a dispute"}
                    </option>
                  ))}
                </select>
              </label>
              <Reason />
            </Submit>
          </details>
        )}
    </>
  );
}
export function Bookings() {
  const { data, owner } = useAcademy();
  return (
    <section>
      <h2>Bookings and cases</h2>
      {!data.bookings.length && <p>No bookings yet.</p>}
      <div className={styles.grid}>
        {data.bookings.map((b) => {
          const c = data.courses.find((c) => c.id === b.course_id);
          const cases = data.cases.filter((x) => x.booking_id === b.id);
          const payment = b.payment;
          const independent =
            owner && ![b.trainer_id, b.learner_id].includes(data.userId);
          const refund = cases.some(
            (x) => x.kind === "refund" && x.status === "approved",
          );
          return (
            <article key={b.id}>
              <strong>
                {b.status} · {b.payment_option}{" "}
                {b.attendance && " · " + b.attendance}
              </strong>
              <h3>{c?.title ?? "Academy booking"}</h3>
              <small>Booking {b.id}</small>
              {c && (
                <p>
                  {c.venue} · {dateLabel(c.starts_at)} (UK)
                </p>
              )}
              {payment && (
                <>
                  <p>
                    Paid {cash(payment.paidPence)} of {cash(payment.pricePence)}{" "}
                    · {payment.settlement}
                  </p>
                  {payment.balancePence > 0 &&
                    payment.balanceDueAt &&
                    b.status === "confirmed" && (
                      <strong>
                        Balance {cash(payment.balancePence)} due by{" "}
                        {dateLabel(payment.balanceDueAt)} (UK)
                      </strong>
                    )}
                  {owner && <p>Commission {cash(payment.feePence)}</p>}
                </>
              )}
              {!owner && b.learner_id === data.userId && (
                <LearnerActions
                  booking={b}
                  before={!!c && new Date(c.starts_at) > new Date()}
                />
              )}
              {!owner &&
                b.trainer_id === data.userId &&
                b.status === "confirmed" &&
                c &&
                new Date(c.ends_at) <= new Date() && (
                  <Submit
                    label="Record attendance"
                    build={(v) => ({
                      action: "attendance",
                      id: b.id,
                      attendance: v.result as "attended" | "absent",
                    })}
                  >
                    <label>
                      Attendance
                      <select required name="result" defaultValue="">
                        <option value="" disabled>
                          Choose outcome
                        </option>
                        <option value="attended">Attended</option>
                        <option value="absent">Absent</option>
                      </select>
                    </label>
                  </Submit>
                )}
              {cases.map((x) => (
                <details key={x.id}>
                  <summary>
                    {x.kind} · {x.status}
                  </summary>
                  <p>{x.reason}</p>
                  {independent && x.status === "open" && (
                    <Submit
                      label="Record resolution"
                      build={(v) => ({
                        action: "resolve",
                        id: x.id,
                        status: v.status as
                          "approved" | "rejected" | "resolved",
                        reason: v.reason,
                      })}
                    >
                      <label>
                        Decision
                        <select name="status" required defaultValue="">
                          <option disabled value="">
                            Choose outcome
                          </option>
                          {x.kind === "refund" ? (
                            <>
                              <option value="approved">Approve refund</option>
                              <option value="rejected">Reject refund</option>
                            </>
                          ) : (
                            <option value="resolved">Resolve dispute</option>
                          )}
                        </select>
                      </label>
                      <Reason />
                    </Submit>
                  )}
                </details>
              ))}
              {independent &&
                payment?.settlement === "held" &&
                (refund ||
                  (b.status === "completed" &&
                    !cases.some((x) => x.status === "open"))) && (
                  <Submit
                    label={refund ? "Process refund" : "Release trainer payout"}
                    build={() => ({
                      action: refund ? "refund" : "payout",
                      bookingId: b.id,
                    })}
                  >
                    <label>
                      <input required type="checkbox" />I reviewed the payments,
                      outstanding cases and settlement amount.
                    </label>
                  </Submit>
                )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
