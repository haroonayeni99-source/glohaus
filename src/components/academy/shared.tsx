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
import styles from "./academy.module.css";

export type Course = {
  photos?: { id: string; url: string; kind: string; alt_text: string }[];
  image_url?: string | null;
  format?: string;
  level?: string;
  sessions?: { starts_at: string; ends_at: string }[] | null;
  id: string;
  trainer_id: string;
  trainer_name: string;
  title: string;
  description: string;
  category: string;
  qualification: "attendance" | "accredited";
  accreditation: string | null;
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
};
export type Booking = {
  id: string;
  course_id: string;
  trainer_id: string;
  learner_id: string;
  status: string;
  payment_option: string;
  attendance: string | null;
  payment?: {
    pricePence: number;
    paidPence: number;
    balancePence: number;
    balanceDueAt: string | null;
    settlement: string;
    feePence: number;
  } | null;
};
export type Overview = {
  catalogueUnavailable?: boolean;
  publicCourseIds?: string[];
  userId: string;
  partnersEnabled: boolean;
  klarnaEnabled: boolean;
  trainers: {
    profile_image_url?: string | null;
    cover_image_url?: string | null;
    description?: string;
    biography?: string;
    verified_qualifications?: string;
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
export function CourseFacts({ course: c }: { course: Course }) {
  return (
    <>
      <div className={styles.badge}>
        {c.category} · {c.trainer_name}
      </div>
      <h3>{c.title}</h3>
      <p>{c.description}</p>
      <p>
        {c.venue}
        <br />
        <time dateTime={c.starts_at}>{dateLabel(c.starts_at)}</time> –{" "}
        <time dateTime={c.ends_at}>{dateLabel(c.ends_at)}</time> (UK)
      </p>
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
