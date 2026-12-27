"use client";
import { useState } from "react";
import {
  activityWorkload,
  type ActivityPage,
} from "@/modules/owner-activity/domain";
export function OwnerActivity({
  initial,
  performance = false,
}: {
  initial: ActivityPage;
  performance?: boolean;
}) {
  const [page, setPage] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState("");
  async function load(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget),
      p = new URLSearchParams();
    for (const key of ["q", "actor", "action"]) {
      const v = String(form.get(key) ?? "").trim();
      if (v) p.set(key, v);
    }
    for (const key of ["from", "to"]) {
      const v = String(form.get(key) ?? "");
      if (v) p.set(key, new Date(v).toISOString());
    }
    setQuery(p.toString());
    try {
      const r = await fetch("/api/v1/admin/activity?" + p, {
        cache: "no-store",
      });
      if (!r.ok) throw Error();
      setPage(await r.json());
    } catch {
      setError(
        "Activity could not be loaded. Previous results remain visible.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function more() {
    if (!page.next || busy) return;
    setBusy(true);
    setError("");
    try {
      const p = new URLSearchParams(query);
      p.set("before", page.next.before);
      p.set("cursor", page.next.cursor);
      const r = await fetch("/api/v1/admin/activity?" + p, {
        cache: "no-store",
      });
      if (!r.ok) throw Error();
      const next: ActivityPage = await r.json();
      setPage((v) => ({
        ...next,
        items: [
          ...v.items,
          ...next.items.filter((n) => !v.items.some((x) => x.id === n.id)),
        ],
      }));
    } catch {
      setError("The next page could not be loaded.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>Read-only records. Audit entries cannot be edited or erased here.</p>
      {!page.completeHistory && (
        <p role="status">
          This view covers the latest 100 legacy audit records. Full
          multi-source history requires the recovery-safe database release.
        </p>
      )}
      <form onSubmit={load}>
        <fieldset disabled={busy}>
          <legend>Filter activity</legend>
          <label>
            Search action, account, reference or explanation
            <input name="q" type="search" maxLength={200} />
          </label>
          <label>
            Employee account ID
            <input name="actor" />
          </label>
          <label>
            Exact action
            <input name="action" maxLength={100} />
          </label>
          <label>
            From (device time)
            <input name="from" type="datetime-local" />
          </label>
          <label>
            To (device time)
            <input name="to" type="datetime-local" />
          </label>
          <button>Search</button>
        </fieldset>
      </form>
      <p role="status">{error}</p>
      {performance ? (
        <>
          <h2>Recorded workload</h2>
          <p>
            Counts reflect the records currently loaded. Refund authorisation is
            distinct from processor execution. These figures are not a ranking
            or a complete performance assessment.
          </p>
          {activityWorkload(page.items).map((a) => (
            <article key={a.actorId}>
              <h3>{a.actorName}</h3>
              <p>
                {a.actions} recorded actions · {a.approvals} approvals ·{" "}
                {a.declines} declines · {a.informationRequests} information
                requests · {a.casesResolved} recorded safety-report resolutions
              </p>
              <p>
                {a.refundAuthorisations} refund authorisations · £
                {(a.refundAuthorisedPence / 100).toFixed(2)} authorised
              </p>
            </article>
          ))}
          <p>
            Assigned workload, resolution time, decision reversals and
            unusual-activity assessments require their separate lifecycle
            evidence. Missing evidence is not treated as zero.
          </p>
        </>
      ) : (
        page.items.map((r) => (
          <article
            key={r.id}
            style={{
              overflowWrap: "anywhere",
              borderBottom: "1px solid",
              paddingBlock: 16,
            }}
          >
            <h2>{r.action}</h2>
            <p>
              {r.actorName ?? r.actorId ?? "Historical actor unavailable"} ·{" "}
              {r.actorRole ?? "Role not recorded"} ·{" "}
              {new Date(r.at).toLocaleString("en-GB")}
            </p>
            <p>
              {r.targetType ?? "Record"} · {r.targetId ?? "Target not recorded"}{" "}
              · {r.id}
            </p>
            {r.reason && <p>{r.reason}</p>}
            {r.amountPence !== null && (
              <p>Recorded amount: £{(r.amountPence / 100).toFixed(2)}</p>
            )}
            {(r.previous || r.updated) && (
              <details>
                <summary>Recorded state change</summary>
                <p>
                  Previous:{" "}
                  {r.previous ? JSON.stringify(r.previous) : "Not recorded"}
                </p>
                <p>
                  Updated:{" "}
                  {r.updated ? JSON.stringify(r.updated) : "Not recorded"}
                </p>
              </details>
            )}
          </article>
        ))
      )}
      {!page.items.length && <p>No matching records in this view.</p>}
      {page.hasMore && (
        <button disabled={busy} onClick={more}>
          Load older records
        </button>
      )}
    </>
  );
}
