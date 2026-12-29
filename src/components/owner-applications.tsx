"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SupportCase } from "@/modules/support/cases";
import type { SupportRequest } from "@/modules/support/domain";
import {
  applicationStatus,
  isApplication,
  matchesApplication,
  type Decision,
} from "@/modules/applications/domain";
const tabs = [
  ["all", "All applications"],
  ["pending", "Pending review"],
  ["approved", "Approved"],
  ["declined", "Declined"],
  ["awaiting_information", "Awaiting information"],
  ["suspended", "Suspended"],
  ["revoked", "Revoked"],
];
export function OwnerApplications({
  requests,
  history,
  ready,
}: {
  requests: SupportRequest[];
  history: Decision[];
  ready: boolean;
}) {
  const [tab, setTab] = useState("all"),
    [query, setQuery] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  const posting = useRef(false);
  const apps = requests.filter(isApplication);
  async function decide(
    event: React.FormEvent<HTMLFormElement>,
    r: SupportRequest,
    d?: Decision,
  ) {
    event.preventDefault();
    if (posting.current || !ready) return;
    const form = new FormData(
      event.currentTarget,
      (event.nativeEvent as SubmitEvent).submitter,
    );
    if (
      form.get("decision") === "awaiting_information" &&
      String(form.get("reason") || "").trim().length < 5
    ) {
      setMessage("Describe the information the applicant needs to supply.");
      return;
    }
    posting.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/admin/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: r.id,
          decision: form.get("decision"),
          reason: form.get("reason"),
          revision: d?.revision ?? 0,
        }),
      });
      if (!response.ok || (await response.json())?.saved !== true)
        throw Error();
      setMessage(
        "Decision recorded. Access remains subject to the applicable release requirements.",
      );
      router.refresh();
    } catch {
      setMessage(
        "Decision could not be confirmed. Reload before trying again.",
      );
    } finally {
      posting.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        Platform approval, professional verification and external course
        recognition are separate decisions.
      </p>
      {!ready && (
        <p role="status">
          Applications are available for review. Decision recording is awaiting
          the recovery-safe database release. Existing comments do not grant
          trainer access.
        </p>
      )}
      <label>
        Search applications
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name, email, business or reference"
        />
      </label>
      <nav
        aria-label="Application status"
        style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
      >
        {tabs.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={key === tab}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      <p role="status">{message}</p>
      {apps
        .filter((r) => matchesApplication(r, query))
        .filter(
          (r) =>
            tab === "all" ||
            applicationStatus(
              r,
              history.find((d) => d.application_id === r.id),
            ) === tab,
        )
        .map((r) => {
          const d = history.find((d) => d.application_id === r.id);
          return (
            <article
              key={r.id}
              style={{
                overflowWrap: "anywhere",
                borderBottom: "1px solid",
                paddingBlock: 20,
              }}
            >
              <h2>{r.name}</h2>
              <p>
                {r.reference.replace(
                  /^(Academy|Professional) application: /,
                  "",
                )}{" "}
                · {applicationStatus(r, d).replaceAll("_", " ")}
              </p>
              <p>
                {r.email} · Reference: {r.id}
              </p>
              <p>Applied {new Date(r.created_at).toLocaleString("en-GB")}</p>
              <details>
                <summary>Applicant evidence and supporting information</summary>
                <p style={{ whiteSpace: "pre-wrap" }}>{r.message}</p>
                <a href="/admin#support">
                  Review submitted documents and case history in Support &amp;
                  Disputes
                </a>
              </details>
              <ApplicationHistory id={r.id} />
              {history
                .filter((x) => x.application_id === r.id)
                .map((x) => (
                  <p key={x.revision}>
                    {x.decision} · {x.reviewer} ·{" "}
                    {new Date(x.decided_at).toLocaleString("en-GB")} —{" "}
                    {x.reason}
                  </p>
                ))}
              <form onSubmit={(e) => decide(e, r, d)}>
                <fieldset disabled={busy || !ready}>
                  <label>
                    Optional note, or information the applicant needs to supply
                    <textarea name="reason" maxLength={1000} />
                  </label>
                  <button type="submit" name="decision" value="approved">
                    Approve
                  </button>
                  <button type="submit" name="decision" value="declined">
                    Decline
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="awaiting_information"
                  >
                    Request More Information
                  </button>
                  {d && (
                    <>
                      <button type="submit" name="decision" value="suspended">
                        Suspend
                      </button>
                      <button type="submit" name="decision" value="revoked">
                        Revoke
                      </button>
                    </>
                  )}
                </fieldset>
              </form>
            </article>
          );
        })}
      {!apps.length && <p>No applications found.</p>}
    </>
  );
}

function ApplicationHistory({ id }: { id: string }) {
  const [data, setData] = useState<SupportCase | null>(null),
    [notice, setNotice] = useState("");
  async function load() {
    setNotice("Loading history…");
    try {
      const response = await fetch(`/api/v1/support/${id}`, {
        cache: "no-store",
      });
      if (!response.ok) throw Error();
      setData(await response.json());
      setNotice("");
    } catch {
      setNotice(
        "History could not be loaded. Reload before making a decision.",
      );
    }
  }
  return (
    <section>
      <button type="button" onClick={load}>
        View documents and previous decisions
      </button>
      <p role="status">{notice}</p>
      {data && (
        <>
          <h3>Supporting documents</h3>
          {!data.evidence.length && <p>No documents attached.</p>}
          {data.evidence.map((f) => (
            <p key={f.id}>
              <a
                href={`/api/v1/support/${id}/evidence/${f.id}`}
                target="_blank"
                rel="noreferrer"
              >
                {f.caption || "Supporting document"}
              </a>
            </p>
          ))}
          <h3>Case history</h3>
          {data.events.map((e) => (
            <p key={e.id}>
              {new Date(e.created_at).toLocaleString("en-GB")} ·{" "}
              {e.fromStaff ? "Staff" : "Applicant"} ·{" "}
              {e.public ? "Applicant-visible" : "Private"}: {e.body}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
