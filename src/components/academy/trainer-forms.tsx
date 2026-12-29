"use client";
import {
  createContext,
  useContext,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { TrainerChange } from "@/modules/academy/trainer-change";
import { ActionLoading } from "@/components/action-loading";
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
  qualification: "attendance" | "completion" | "none" | "accredited";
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
export type Overview = {
  catalogueUnavailable?: boolean;
  publicCourseIds?: string[];
  instructors?: {
    id: string;
    organisation_id: string;
    biography?: string;
    verified_qualifications?: string;
    name: string;

    status: string;
    verified_until: string | null;
  }[];
  userId: string;
  partnersEnabled: boolean;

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

    status: string;
    verified_until: string | null;
  }[];
  courses: Course[];
};
type Action = TrainerChange;
type State = {
  data: Overview;
  busy: boolean;
  save: (change: unknown) => Promise<boolean>;
};
export const Workspace = createContext<State | null>(null);
export function useAcademy() {
  const context = useContext(Workspace);
  if (!context) throw Error("Academy context unavailable");
  return context;
}

export function Submit({
  label,
  build,
  children,
}: {
  label: string;
  build: (values: Record<string, string>) =>
    | Action
    | (Omit<Extract<Action, { action: "apply" }>, "accepted"> & {
        accepted: boolean;
      });
  children?: ReactNode;
}) {
  const { busy, save } = useAcademy();
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage("");
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    try {
      await save(build(fields));
    } catch {
      setMessage("Check the form details and session dates, then try again.");
      form.reportValidity();
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {children}
        <button type="submit">
          <ActionLoading busy={busy}>{label}</ActionLoading>
        </button>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  );
}
