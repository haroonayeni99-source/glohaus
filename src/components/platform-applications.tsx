"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/branded-link";
import type { ApplicantCase } from "@/modules/applications/intake";
export function PlatformApplications({ cases }: { cases: ApplicantCase[] }) {
  const [kind, setKind] = useState<"professional" | "partnership">(
      "professional",
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  async function send(body: unknown, method = "POST") {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/v1/professional/applications", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setMessage(
        r.ok
          ? method === "PATCH"
            ? "Information received for review."
            : "Application received. You can follow its progress below."
          : r.status === 409
            ? "You already have an application of this type. Continue it below."
            : "Could not confirm the change. Check the required information and refresh before trying again.",
      );
      if (r.ok) router.refresh();
    } catch {
      setMessage("Could not confirm the change. Please refresh.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        The applicant supplies the evidence; the Owner reviews it and records a
        decision. Platform approval does not replace Stripe checks, safety
        requirements or external accreditation. No payment, commission or
        referral agreement is accepted through this application.
      </p>
      <p role="status">{message}</p>
      <Link href="/professional/academy">
        Independent trainer or training organisation application
      </Link>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = new FormData(e.currentTarget);
          void send({
            kind,
            name: v.get("name"),
            subjects: v.get("subjects"),
            experience: v.get("experience"),
            qualifications: v.get("qualifications"),
            portfolio: v.get("portfolio"),
            safety: v.get("safety"),
            documents: v.get("documents"),
            instructors: v.get("instructors") || "",
            accurate: v.get("accurate") === "on",
          });
        }}
      >
        <h2>Apply for platform approval</h2>
        <label>
          Application type
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
          >
            <option value="professional">Professional verification</option>
            <option value="partnership">Academy partnership</option>
          </select>
        </label>
        <label>
          Professional or business name
          <input name="name" required minLength={2} maxLength={100} />
        </label>
        <label>
          Services or subjects
          <input name="subjects" required minLength={3} maxLength={250} />
        </label>
        <label>
          Relevant experience
          <textarea name="experience" required minLength={20} maxLength={800} />
        </label>
        <label>
          Qualifications, if held
          <textarea name="qualifications" maxLength={400} />
        </label>
        <label>
          Portfolio and demonstration references
          <textarea name="portfolio" required minLength={10} maxLength={350} />
        </label>
        <label>
          Safety and compliance arrangements
          <textarea name="safety" required minLength={10} maxLength={500} />
        </label>
        <label>
          Supporting document references
          <textarea name="documents" required minLength={10} maxLength={500} />
        </label>
        <p>
          Use private evidence references. You can attach photographs or scans
          securely after submitting. Do not include bank details, passwords or
          other people’s private information.
        </p>
        {kind === "partnership" && (
          <label>
            Teaching team and instructor evidence
            <textarea
              name="instructors"
              required
              minLength={10}
              maxLength={350}
            />
          </label>
        )}
        <label>
          <input type="checkbox" name="accurate" required />I confirm this
          information and evidence is accurate.
        </label>
        <button disabled={busy}>Submit application</button>
      </form>
      <h2>Your applications</h2>
      {cases.length ? (
        cases.map((c) => {
          const d = c.applicationDecision;
          const status =
            d?.decision === "awaiting_information" &&
            c.information_received_at &&
            Date.parse(c.information_received_at) > Date.parse(d.decided_at)
              ? "Pending review"
              : (d?.decision ?? c.status);
          return (
            <article key={c.id}>
              <h3>{c.reference}</h3>
              <p>
                {status.replaceAll("_", " ")} · Reference: {c.id}
              </p>
              <p>
                Applied{" "}
                {new Date(c.created_at).toLocaleString("en-GB", {
                  timeZone: "Europe/London",
                })}
              </p>
              {c.events
                .filter((e) => e.public)
                .map((e) => (
                  <p key={e.id}>
                    {e.fromStaff ? "Review team" : "You"}: {e.body}
                  </p>
                ))}
              <ApplicationEvidence application={c} />
              {!["declined", "revoked"].includes(d?.decision ?? "") && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = new FormData(e.currentTarget);
                    void send({ id: c.id, message: v.get("message") }, "PATCH");
                  }}
                >
                  <label>
                    Reply with additional information
                    <textarea
                      name="message"
                      minLength={10}
                      maxLength={2000}
                      required
                    />
                  </label>
                  <button disabled={busy}>Send information</button>
                </form>
              )}
            </article>
          );
        })
      ) : (
        <p>No applications yet.</p>
      )}
    </>
  );
}
function ApplicationEvidence({
  application: c,
}: {
  application: ApplicantCase;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <section>
      <h4>Supporting documents</h4>
      {c.evidence.map((f) => (
        <p key={f.id}>
          <a
            href={`/api/v1/professional/applications/${c.id}/evidence/${f.id}`}
            target="_blank"
            rel="noreferrer"
          >
            {f.caption || "Supporting evidence"}
          </a>
        </p>
      ))}
      {c.evidence.length < 5 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = e.currentTarget,
              v = new FormData(form),
              file = v.get("file");
            if (!(file instanceof File) || !file.size || file.size > 3000000) {
              setMessage("Choose an image smaller than 3 MB.");
              return;
            }
            setBusy(true);
            try {
              const base64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () =>
                  resolve(String(reader.result).split(",")[1]);
                reader.onerror = reject;
                reader.readAsDataURL(file);
              });
              const result = await fetch(
                `/api/v1/professional/applications/${c.id}/evidence`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ base64, altText: v.get("caption") }),
                },
              );
              setMessage(
                result.ok
                  ? "Evidence attached."
                  : "Could not attach this evidence.",
              );
              if (result.ok) {
                form.reset();
                router.refresh();
              }
            } catch {
              setMessage("Evidence could not be confirmed.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Photograph or scan
            <input
              type="file"
              name="file"
              accept="image/jpeg,image/png,image/webp"
              required
            />
          </label>
          <label>
            Evidence description
            <input name="caption" required minLength={3} maxLength={200} />
          </label>
          <button disabled={busy}>Attach privately</button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
