"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CourseRecognition } from "@/modules/academy/recognition";
export function RecognitionWorkspace({
  owner,
  records,
  courses = [],
  delegated = false,
}: {
  owner: boolean;
  delegated?: boolean;
  records: CourseRecognition[];
  courses?: { id: string; title: string }[];
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  async function save(body: unknown) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/v1/academy/recognition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        setMessage("Recorded.");
        router.refresh();
      } else
        setMessage(
          response.status === 409
            ? "The record changed. Refresh before making a decision."
            : "Could not save. Check the evidence, course details and required explanation.",
        );
    } catch {
      setMessage("Could not confirm the change. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        Trainer approval and professional qualifications do not confer
        recognition on a course. External claims require evidence for this
        specific course.
      </p>
      <p role="status">{message}</p>
      {!owner && courses.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = new FormData(e.currentTarget);
            void save({
              action: "submitRecognition",
              course_id: v.get("course"),
              evidence: v.get("evidence"),
            });
          }}
        >
          <label>
            Course
            <select name="course" required>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Supporting evidence and awarding-body reference
            <textarea
              name="evidence"
              minLength={10}
              maxLength={2000}
              required
            />
          </label>
          <p>
            Use private evidence references. Do not include passwords or
            learners’ personal information.
          </p>
          <button disabled={busy}>Submit evidence</button>
        </form>
      )}
      {records.length ? (
        records.map((r) => (
          <article key={r.course_id + ":" + r.revision}>
            <h2>{r.title}</h2>
            <p>
              {r.status}
              {r.status === "verified" && !r.current
                ? " · Course changed or recognition expired"
                : ""}
            </p>
            <p>Claim: {r.claim}</p>
            <p>Evidence: {r.evidence}</p>
            {r.reason && <p>Decision: {r.reason}</p>}
            {r.decided_at && (
              <p>
                Decision date:{" "}
                {new Date(r.decided_at).toLocaleString("en-GB", {
                  timeZone: "Europe/London",
                })}
              </p>
            )}
            {r.expires_at && (
              <p>
                Expires:{" "}
                {new Date(r.expires_at).toLocaleDateString("en-GB", {
                  timeZone: "Europe/London",
                })}
              </p>
            )}
            {owner && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    v = new FormData(form),
                    submitter = (e.nativeEvent as SubmitEvent)
                      .submitter as HTMLButtonElement | null;
                  void save({
                    action: "decideRecognition",
                    course_id: r.course_id,
                    revision: r.revision,
                    status: submitter?.value,
                    reason: v.get("reason"),
                    expires_at: v.get("expiry")
                      ? new Date(String(v.get("expiry"))).toISOString()
                      : null,
                  });
                }}
              >
                <label>
                  Explanation
                  <textarea
                    required
                    name="reason"
                    minLength={delegated ? 10 : 5}
                    maxLength={500}
                  />
                </label>
                <label>
                  Expiry only if required by the external recognition
                  <input type="datetime-local" name="expiry" />
                </label>
                <div>
                  <button disabled={busy} value="verified">
                    Approve
                  </button>
                  <button disabled={busy} value="declined">
                    Decline
                  </button>
                  <button disabled={busy} value="awaiting_information">
                    Request More Information
                  </button>
                  {r.status === "verified" && (
                    <button disabled={busy} value="revoked">
                      Revoke recognition
                    </button>
                  )}
                </div>
              </form>
            )}
          </article>
        ))
      ) : (
        <p>No course recognition requests.</p>
      )}
    </>
  );
}
