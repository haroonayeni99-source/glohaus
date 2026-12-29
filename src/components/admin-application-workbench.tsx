"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminApplicationWorkbench } from "@/modules/admin-permissions/workbench";
import { applicationCapability } from "@/modules/admin-permissions/workbench";
import { meaningfulAdminReason } from "@/modules/admin-permissions/policy";
import {
  applicationStatus,
  matchesApplication,
} from "@/modules/applications/domain";
import type { SupportCase } from "@/modules/support/cases";
export function AdminApplicationWorkbenchView({
  data,
}: {
  data: AdminApplicationWorkbench;
}) {
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [details, setDetails] = useState<Record<string, SupportCase>>({});
  const router = useRouter();
  return (
    <>
      <p>
        Your Owner-assigned permissions control each action. Owner settings,
        financial configuration and Activity &amp; Audit History remain
        restricted.
      </p>
      {data.permissions.includes("refunds.authorise") && (
        <nav aria-label="Refund queues">
          <a href="/admin/academy/refunds">Academy refund queue</a>{" "}
          <a href="/admin/product-refunds">Product refund queue</a>
        </nav>
      )}
      {data.permissions.includes("courses.manage") && (
        <p>
          <a href="/admin/courses">Course review</a>
        </p>
      )}
      {data.permissions.includes("certificates.review") && (
        <nav aria-label="Certificate tools">
          <a href="/admin/academy/recognition">Course recognition</a>{" "}
          <a href="/admin/academy/certificates">Learning certificates</a>
        </nav>
      )}
      <p role="status">{message}</p>
      <label>
        Search applications
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <label>
        Status
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {[
            "all",
            "pending",
            "approved",
            "declined",
            "awaiting_information",
            "suspended",
            "revoked",
          ].map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      {data.requests
        .filter((r) => matchesApplication(r, query))
        .filter(
          (r) =>
            status === "all" ||
            applicationStatus(
              r,
              data.history.find((d) => d.application_id === r.id),
            ) === status,
        )
        .map((r) => {
          const history = data.history.filter((d) => d.application_id === r.id),
            latest = history[0],
            canDecide = data.permissions.includes(
              applicationCapability(r.reference),
            ),
            canSuspend = data.permissions.includes(
              applicationCapability(r.reference, true),
            );
          return (
            <article key={r.id}>
              <h2>{r.name}</h2>
              <p>
                {r.reference} ·{" "}
                {applicationStatus(r, latest).replaceAll("_", " ")}
              </p>
              <p>
                {r.email} · {r.id}
              </p>
              <p>
                Applied{" "}
                {new Date(r.created_at).toLocaleString("en-GB", {
                  timeZone: "Europe/London",
                })}
              </p>
              <details>
                <summary>Submitted experience and evidence references</summary>
                <p style={{ whiteSpace: "pre-wrap" }}>{r.message}</p>
              </details>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const response = await fetch(
                      "/api/v1/admin/applications/" + r.id,
                      { cache: "no-store" },
                    );
                    if (!response.ok) throw Error();
                    const body = await response.json();
                    setDetails((v) => ({ ...v, [r.id]: body }));
                  } catch {
                    setMessage("Could not load this application history.");
                  }
                }}
              >
                View case history and permitted documents
              </button>
              {details[r.id] && (
                <section>
                  {details[r.id].events.map((e) => (
                    <p key={e.id}>
                      {e.fromStaff ? "Review team" : "Applicant"}: {e.body}
                    </p>
                  ))}
                  {details[r.id].evidence.map((f) => (
                    <p key={f.id}>
                      <a
                        href={`/api/v1/support/${r.id}/evidence/${f.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {f.caption}
                      </a>
                    </p>
                  ))}
                </section>
              )}
              {history.map((d) => (
                <p key={d.revision}>
                  {d.decision} · {d.reviewer} ·{" "}
                  {new Date(d.decided_at).toLocaleString("en-GB", {
                    timeZone: "Europe/London",
                  })}{" "}
                  · {d.reason}
                </p>
              ))}
              {(canDecide || canSuspend) && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (busy) return;
                    const v = new FormData(
                      e.currentTarget,
                      (e.nativeEvent as SubmitEvent).submitter,
                    );
                    const reason = String(v.get("reason") ?? "");
                    if (!meaningfulAdminReason(reason)) {
                      setMessage(
                        "Provide a meaningful explanation with at least three words.",
                      );
                      return;
                    }
                    setBusy(true);
                    try {
                      const response = await fetch(
                        "/api/v1/admin/applications",
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            id: r.id,
                            decision: v.get("decision"),
                            reason,
                            revision: latest?.revision ?? 0,
                          }),
                        },
                      );
                      setMessage(
                        response.ok
                          ? "Decision recorded and applicant notification queued."
                          : response.status === 409
                            ? "Another reviewer changed this application. Refresh before deciding."
                            : "Decision was not saved. Check your permissions and explanation.",
                      );
                      if (response.ok) router.refresh();
                    } catch {
                      setMessage(
                        "Could not confirm the decision. Refresh before trying again.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label>
                    Required explanation
                    <textarea
                      name="reason"
                      required
                      minLength={10}
                      maxLength={1000}
                    />
                  </label>
                  {canDecide && (
                    <>
                      <button disabled={busy} name="decision" value="approved">
                        Approve
                      </button>
                      <button disabled={busy} name="decision" value="declined">
                        Decline
                      </button>
                      <button
                        disabled={busy}
                        name="decision"
                        value="awaiting_information"
                      >
                        Request More Information
                      </button>
                    </>
                  )}
                  {canSuspend &&
                    latest &&
                    ["approved", "suspended"].includes(latest.decision) && (
                      <>
                        <button
                          disabled={busy}
                          name="decision"
                          value="suspended"
                        >
                          Suspend
                        </button>
                        <button disabled={busy} name="decision" value="revoked">
                          Revoke
                        </button>
                      </>
                    )}
                </form>
              )}
            </article>
          );
        })}
      {!data.requests.length && (
        <p>
          {data.permissions.includes("applications.view")
            ? "No applications."
            : "Application-review access is not assigned to your account."}
        </p>
      )}
    </>
  );
}
