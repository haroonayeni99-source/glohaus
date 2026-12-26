"use client";
import {
  createContext,
  useContext,
  type FormEvent,
  type ReactNode,
} from "react";
import type { z } from "zod";
import type { academyAction } from "@/modules/academy/contract";
import { ActionLoading } from "@/components/action-loading";
import Image from "next/image";
import { trainingFormats } from "@/modules/academy/marketplace";
import styles from "./academy.module.css";

export type Course = {
  photos?: { id: string; url: string; kind: string; alt_text: string }[];
  instructor?: {
    name: string;
    biography: string;
    verified_qualifications: string;
  } | null;
  image_url?: string | null;
  demonstration_url?: string | null;
  id: string;
  trainer_id: string;
  trainer_name: string;
  title: string;
  description: string;
  category: string;
  qualification: "attendance" | "accredited";
  accreditation: string | null;
  sessions?: { starts_at: string; ends_at: string }[] | null;
  starts_at: string;
  ends_at: string;
  venue: string;
  capacity: number;
  available: number;
  price_pence: number;
  deposit_pence: number | null;
  status: string;
  revision: number;
  share_code?: string;
  level?: string;
  format?: string;
  learning_outcomes?: string;
  requirements?: string;
  cancellation_terms?: string;
  instructor_id?: string | null;
  rescheduled_at?: string | null;
  previous_starts_at?: string | null;
  schedule_change_reason?: string | null;
};
export type Booking = {
  id: string;
  course_id: string;
  trainer_id: string;
  learner_id: string;
  status: string;
  payment_option: string;
  attendance: string | null;
  check_in_code?: string | null;
  checked_in_at?: string | null;
  learner_confirmed_at?: string | null;
  completion_evidence?: string | null;
  completion_recorded_at?: string | null;
  payment?: {
    pricePence: number;
    paidPence: number;
    balancePence: number;
    balanceDueAt: string | null;
    settlement: string;
    feePence: number;
    refundedPence?: number;
    providerPence?: number | null;
    expectedReleaseAt?: string;
    stripeTransferStatus?: string;
    stripeSettlementStatus?: string;
    processingFeePence?: number | null;
    bankPayoutStatus?: string;
    refunds?: {
      amountPence: number;
      status: string;
      initiatedAt: string | null;
      recoveryStatus?: string | null;
    }[];
  } | null;
};
export type Overview = {
  catalogueUnavailable?: boolean;
  publicCourseIds?: string[];
  instructors?: {
    id: string;
    organisation_id: string;
    biography?: string;
    verified_qualifications?: string;
    name: string;
    evidence: string;
    status: string;
    verified_until: string | null;
  }[];
  userId: string;
  partnersEnabled: boolean;
  klarnaEnabled: boolean;
  paymentsEnabled?: boolean;
  trainers: {
    verified_qualifications?: string;
    profile_image_url?: string | null;
    cover_image_url?: string | null;
    description?: string;
    biography?: string;
    portfolio?: { type: "image" | "video"; url: string; caption: string }[];
    user_id: string;
    kind: string;
    name: string;
    evidence: string;
    status: string;
    verified_until: string | null;
  }[];
  courses: Course[];
  bookings: Booking[];
  reviews: {
    course_id: string;
    booking_id: string;
    rating: number;
    body: string;
  }[];
  cases: {
    id: string;
    booking_id: string;
    kind: string;
    reason: string;
    status: string;
    review_due_at?: string;
    decision_due_at?: string;
    messages?: { id: string; body: string; kind: string; created_at: string }[];
  }[];
};
type Action =
  | z.input<typeof academyAction>
  | { action: "checkout" | "refund" | "payout"; bookingId: string };
type State = {
  data: Overview;
  owner: boolean;
  busy: boolean;
  preview?: boolean;
  save: (action: Action) => Promise<boolean>;
};
export const Workspace = createContext<State | null>(null);
export function useAcademy() {
  const context = useContext(Workspace);
  if (!context) throw Error("Academy context unavailable");
  return context;
}

export const cash = (pence: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(
    pence / 100,
  );
export const dateLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/London",
  });
export function Reason() {
  return (
    <label>
      Reason
      <textarea required name="reason" minLength={5} maxLength={500} />
    </label>
  );
}
export function Submit({
  label,
  build,
  children,
}: {
  label: string;
  build: (values: Record<string, string>) => Action;
  children?: ReactNode;
}) {
  const { busy, preview, save } = useAcademy();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    if (await save(build(fields))) form.reset();
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {children}
        <button type="submit" disabled={preview}>
          <ActionLoading busy={busy}>{label}</ActionLoading>
        </button>
      </fieldset>
    </form>
  );
}
export function CourseFacts({
  course: c,
  hideTitle = false,
}: {
  course: Course;
  hideTitle?: boolean;
}) {
  return (
    <>
      <div className={styles.badge}>
        {c.category} · {c.trainer_name}
      </div>
      {!hideTitle && <h3>{c.title}</h3>}
      {c.image_url && (
        <Image
          src={c.image_url}
          alt={c.title}
          width={1000}
          height={600}
          style={{ width: "100%", height: "auto", borderRadius: 8 }}
          unoptimized
        />
      )}
      {c.demonstration_url && (
        <video
          src={c.demonstration_url}
          controls
          preload="none"
          aria-label="Course demonstration"
          style={{ width: "100%" }}
        />
      )}
      {c.rescheduled_at && (
        <p role="status">
          Dates changed
          {c.previous_starts_at
            ? ` from ${dateLabel(c.previous_starts_at)} (UK)`
            : ""}
          . {c.schedule_change_reason} Existing learners can request
          cancellation or a refund in My Learning.
        </p>
      )}
      <p>{c.description}</p>
      {c.instructor && (
        <section>
          <h4>Your instructor · {c.instructor.name}</h4>
          <p>{c.instructor.biography}</p>
          {c.instructor.verified_qualifications && (
            <p>
              Verified qualifications · {c.instructor.verified_qualifications}
            </p>
          )}
        </section>
      )}
      <p>
        {trainingFormats[c.format as keyof typeof trainingFormats] ??
          "In person"}{" "}
        · {c.level ?? "Beginner"} ·{" "}
        {Math.round(
          (
            c.sessions ?? [{ starts_at: c.starts_at, ends_at: c.ends_at }]
          ).reduce(
            (sum, session) =>
              sum + Date.parse(session.ends_at) - Date.parse(session.starts_at),
            0,
          ) / 36000,
        ) / 100}{" "}
        teaching hours
      </p>
      {c.learning_outcomes && (
        <details>
          <summary>What you will learn</summary>
          <p>{c.learning_outcomes}</p>
        </details>
      )}
      {c.requirements && (
        <details>
          <summary>Essential requirements</summary>
          <p>{c.requirements}</p>
        </details>
      )}
      {c.cancellation_terms && (
        <details>
          <summary>Cancellation terms</summary>
          <p>{c.cancellation_terms}</p>
          <p>Your statutory rights are unaffected.</p>
        </details>
      )}
      <p>
        {c.venue}
        <br />
        <time dateTime={c.starts_at}>{dateLabel(c.starts_at)}</time> –{" "}
        <time dateTime={c.ends_at}>{dateLabel(c.ends_at)}</time> (UK)
      </p>
      {c.sessions && c.sessions.length > 1 && (
        <details>
          <summary>All {c.sessions.length} sessions (UK time)</summary>
          <ol>
            {c.sessions.map((session, i) => (
              <li key={i}>
                {dateLabel(session.starts_at)} – {dateLabel(session.ends_at)}
              </li>
            ))}
          </ol>
        </details>
      )}
      <p>
        {c.qualification === "accredited"
          ? "Accredited · " + c.accreditation
          : "Attendance only · No accredited qualification"}
      </p>
      <strong>
        {cash(c.price_pence)} · {c.available} of {c.capacity} places available
      </strong>
    </>
  );
}
