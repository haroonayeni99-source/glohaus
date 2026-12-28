"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/branded-link";
import { trainerTerms, agreementVersion } from "@/modules/academy/contract";
import type { WorkspaceData } from "@/modules/academy/professional-workspace";
import { trainerChange } from "@/modules/academy/trainer-change";
import { Workspace, Submit } from "./trainer-forms";
import { CourseEditor, InstructorEditor } from "./trainer-editors";
import { AcademyPhotos } from "./photos";
import { AcademyCustomisation } from "./customisation";
import styles from "./academy.module.css";

function FormalApplication({ partnersEnabled }: { partnersEnabled: boolean }) {
  return (
    <section>
      <h2>Trainer verification</h2>
      <Submit
        label="Apply for verification"
        build={(v) => ({
          action: "apply",
          kind: v.kind === "partner" ? "partner" : "trainer",
          name: v.name,
          evidence: v.evidence,
          agreement: agreementVersion,
          accepted: v.agreement === "on",
        })}
      >
        <label>
          How will you teach?
          <select required name="kind">
            <option value="trainer">Independent trainer</option>
            {partnersEnabled && (
              <option value="partner">Training organisation</option>
            )}
          </select>
        </label>
        <label>
          Training business name
          <input required name="name" minLength={2} maxLength={120} />
        </label>
        <label>
          Subjects, experience and verification references
          <textarea required name="evidence" minLength={5} maxLength={500} />
        </label>
        <small>
          Do not include student details, private documents or financial
          information.
        </small>
        <label>
          <input required type="checkbox" name="agreement" />
          {trainerTerms}
        </label>
      </Submit>
    </section>
  );
}

export function TrainerWorkspace({
  data,
  manage,
  status,
}: {
  data: WorkspaceData;
  manage: boolean;
  status: string;
}) {
  const { trainer: t, courses, instructors, partnersEnabled, canApply } = data;
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [message, announce] = useState("");
  const feedback = useRef<HTMLParagraphElement>(null);
  const router = useRouter();
  const pending = useRef(false);
  function notify(text: string) {
    announce(text);
    feedback.current?.focus();
  }
  async function save(change: unknown) {
    if (pending.current || refreshing) return false;
    const parsed = trainerChange.safeParse(change);
    if (!parsed.success) {
      notify(parsed.error.issues[0].message);
      return false;
    }
    pending.current = true;
    setSaving(true);
    try {
      const response = await fetch("/api/v1/professional/academy/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (response.status === 403) {
        notify(
          "Check your verification, course end date and instructor approval before saving.",
        );
        return false;
      }
      if (!response.ok) {
        notify(
          response.status === 409
            ? "This course changed. Refresh before trying again."
            : response.status === 400
              ? "Check the details, dates and qualifications. Nothing was saved."
              : "We couldn’t confirm this change. Refresh before trying again.",
        );
        return false;
      }
      if ((await response.json()).saved !== true)
        throw Error("No confirmation");
      notify(
        parsed.data.action === "apply"
          ? "Application received for independent review."
          : parsed.data.action === "saveInstructor"
            ? "Instructor submitted for independent verification."
            : parsed.data.action === "save"
              ? "Draft saved."
              : parsed.data.action === "publishCourse"
                ? "Course published. View it in the Academy marketplace."
                : "Profile saved.",
      );
      refresh(() => router.refresh());
      return true;
    } catch {
      notify("We couldn’t confirm this change. Refresh before trying again.");
      return false;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  const value = {
    data: {
      userId: t?.user_id ?? "",
      trainers: t ? [t] : [],
      courses,
      instructors,
      partnersEnabled,
    },
    busy: saving || refreshing,
    save,
  };
  return (
    <main id="main" className={`pro-main pro-management-page ${styles.shell}`}>
      <header>
        <Link href="/professional">Professional Hub</Link>
        {manage && (
          <Link href="/professional/academy/reviews">
            Learner feedback and responses
          </Link>
        )}
        <h1>
          {manage
            ? "Manage Courses"
            : t
              ? "Application status"
              : "Become a Trainer"}
        </h1>
        {t && (
          <p>
            {t.name} · {status}
          </p>
        )}
      </header>
      <p tabIndex={-1} ref={feedback} role="status">
        {message}
      </p>
      <Workspace.Provider value={value}>
        {manage && t ? (
          <section aria-label="Your training business">
            <AcademyCustomisation key={t.user_id + t.name} trainer={t} />
            <AcademyPhotos trainerId={t.user_id} />
            {t.kind === "partner" && partnersEnabled && (
              <section>
                <h2>Instructors</h2>
                <InstructorEditor key={instructors.length} />
                {instructors.map((i) => (
                  <article key={JSON.stringify(i)}>
                    <h3>{i.name}</h3>
                    <p>
                      {i.status}
                      {i.verified_until
                        ? " until " +
                          new Date(i.verified_until).toLocaleDateString(
                            "en-GB",
                            { timeZone: "Europe/London" },
                          )
                        : ""}
                    </p>
                    <InstructorEditor instructor={i} />
                  </article>
                ))}
              </section>
            )}
            <section>
              <h2>Your courses</h2>
              <Link href="/professional/academy/recognition">
                Course recognition evidence and decisions
              </Link>
              <p>
                Save a draft, then publish an eligible course when it is ready.
                Saving a draft does not take a payment.
              </p>
              <CourseEditor key={courses.length} />
              {courses.length === 0 && <p>No courses yet.</p>}
              {courses.map((c) => (
                <article key={c.id + ":" + c.revision}>
                  <h3>{c.title}</h3>
                  <p>
                    {c.status} ·{" "}
                    {new Date(c.starts_at).toLocaleString("en-GB", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Europe/London",
                    })}{" "}
                    UK · {c.capacity} places
                  </p>
                  <AcademyPhotos courseId={c.id} />
                  {c.status === "draft" ? (
                    <>
                      <CourseEditor course={c} />
                      {data.canPublish && (
                        <button
                          type="button"
                          disabled={saving || refreshing}
                          onClick={() =>
                            void save({
                              action: "publishCourse",
                              id: c.id,
                              revision: c.revision,
                            })
                          }
                        >
                          Publish course
                        </button>
                      )}
                    </>
                  ) : c.status === "published" ? (
                    <Link href={`/academy/courses/${c.id}`}>
                      View public listing
                    </Link>
                  ) : null}
                </article>
              ))}
            </section>
          </section>
        ) : canApply ? (
          <FormalApplication partnersEnabled={partnersEnabled} />
        ) : (
          <p>
            Ask the review team about your training record. Course tools require
            current verification.
          </p>
        )}
      </Workspace.Provider>
      <nav aria-label="Training links" className={styles.row}>
        <Link href="/academy">Find Courses</Link>
        <Link href="/contact?topic=Professional%20account&reference=Academy%20application">
          Contact the review team
        </Link>
      </nav>
    </main>
  );
}
