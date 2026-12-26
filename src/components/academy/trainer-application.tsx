"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
export function TrainerApplication() {
  const [org, setOrg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/professional/academy/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instructors: "",
          ...Object.fromEntries(new FormData(event.currentTarget)),
        }),
      });
      if (response.status === 409) {
        router.refresh();
        setError(
          "There is already an application on this browser. Refresh to view its status.",
        );
        return;
      }
      if (response.status === 429) {
        setError("Please wait an hour before trying again.");
        return;
      }
      if (!response.ok) throw Error();
      const { reference } = await response.json();
      setSaved(reference);
      router.refresh();
    } catch {
      setError(
        "We couldn’t confirm receipt. Check your application status before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (saved)
    return (
      <p role="status">Application received. Keep your reference: {saved}</p>
    );
  return (
    <form
      onSubmit={send}
      aria-label="Academy trainer application"
      aria-busy={busy}
    >
      <fieldset disabled={busy}>
        <label>
          Who will teach?
          <select
            name="kind"
            value={org ? "organisation" : "trainer"}
            onChange={(e) => setOrg(e.target.value === "organisation")}
          >
            <option value="trainer">Independent trainer</option>
            <option value="organisation">Training organisation</option>
          </select>
        </label>
        <label>
          {org ? "Organisation name" : "Trainer or business name"}
          <input
            required
            name="name"
            minLength={2}
            maxLength={100}
            autoComplete="organization"
          />
        </label>
        <label>
          Subjects you teach
          <input required name="subjects" minLength={3} maxLength={250} />
        </label>
        <label>
          Experience and training background
          <textarea
            required
            name="experience"
            minLength={20}
            maxLength={1200}
          />
        </label>
        {org && (
          <label>
            Instructors and their teaching roles
            <textarea
              required
              name="instructors"
              minLength={5}
              maxLength={700}
            />
          </label>
        )}
        <label>
          Qualifications, insurance and certificates offered
          <textarea
            required
            name="qualifications"
            minLength={5}
            maxLength={600}
          />
        </label>
        <small>
          Use descriptions only. Don’t include identification numbers, documents
          or learner details.
        </small>
        <p>
          Our team will review your application and reply to your account email.
          Keep your reference. This browser can show review updates for 90 days.
        </p>
        <button type="submit">
          {busy ? "Sending…" : "Submit application"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

export function TrainerReply() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const router = useRouter();
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setNotice("");
    try {
      const result = await fetch("/api/v1/professional/academy/application", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: new FormData(form).get("message") }),
      });
      if (!result.ok) throw Error();
      form.reset();
      setNotice("Your reply has been sent to the review team.");
      router.refresh();
    } catch {
      setNotice(
        "We couldn’t confirm your reply. Check with the review team before resending.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Reply to the review team</summary>
      <form onSubmit={send}>
        <label>
          Message
          <textarea required minLength={10} maxLength={2000} name="message" />
        </label>
        <small>
          Do not send identity documents, financial details or learner data.
        </small>
        <button type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send reply"}
        </button>
        <p role="status">{notice}</p>
      </form>
    </details>
  );
}
