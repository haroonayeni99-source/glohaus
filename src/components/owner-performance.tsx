"use client";
import { useState } from "react";
import type { PerformanceReport } from "@/modules/owner-performance/repository";
const elapsed = (n: number | null) =>
  n === null ? "Unavailable" : `${(Number(n) / 3600).toFixed(1)} hours`;
export function OwnerPerformance({ initial }: { initial: PerformanceReport }) {
  const [report, setReport] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const v = new FormData(e.currentTarget),
            q = new URLSearchParams();
          for (const key of ["from", "to"])
            if (v.get(key))
              q.set(key, new Date(String(v.get(key))).toISOString());
          if (v.get("actor")) q.set("actor", String(v.get("actor")));
          setBusy(true);
          setError("");
          try {
            const r = await fetch("/api/v1/admin/performance?" + q, {
              cache: "no-store",
            });
            if (!r.ok) throw Error();
            setReport(await r.json());
          } catch {
            setError(
              "Could not load this range. Use a range of at most 366 days.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          From (device time)
          <input name="from" type="datetime-local" />
        </label>
        <label>
          To (device time)
          <input name="to" type="datetime-local" />
        </label>
        <label>
          Team member
          <select name="actor">
            <option value="">All recorded team members</option>
            {initial.workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.display_name}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy}>Apply filters</button>
      </form>
      <p role="status">{error}</p>
      <p>
        {new Date(report.from).toLocaleString("en-GB", {
          timeZone: "Europe/London",
        })}{" "}
        –{" "}
        {new Date(report.to).toLocaleString("en-GB", {
          timeZone: "Europe/London",
        })}{" "}
        UK time
      </p>
      <h2>Recorded team activity and responses</h2>
      {report.workers.map((w) => (
        <article key={w.id}>
          <h3>{w.display_name}</h3>
          <dl>
            <dt>Recorded events</dt>
            <dd>{w.recorded_events}</dd>
            <dt>Application decisions</dt>
            <dd>
              {w.approvals} approved · {w.declines} declined ·{" "}
              {w.information_requests} information requests
            </dd>
            <dt>Recorded failed operations / access denials</dt>
            <dd>
              {w.administrative_failures ?? "Unavailable"} /{" "}
              {w.access_denials ?? "Unavailable"}
            </dd>
            <dt>First public case replies</dt>
            <dd>
              {w.first_replies} · {w.first_replies_after_due} after recorded due
              date
            </dd>
            <dt>Mean time from case submission to first reply</dt>
            <dd>{elapsed(w.mean_first_reply_seconds)}</dd>
            <dt>Mean time from application submission to first decision</dt>
            <dd>{elapsed(w.mean_application_response_seconds)}</dd>
            <dt>Distinct cases with recorded resolutions</dt>
            <dd>{w.cases_resolved}</dd>
            <dt>Refunds authorised</dt>
            <dd>£{(Number(w.authorised_refund_pence) / 100).toFixed(2)}</dd>
          </dl>
        </article>
      ))}
      <h2>Observed processor results (all actors)</h2>
      <p>
        {report.execution.observed_succeeded} succeeded · £
        {(Number(report.execution.observed_succeeded_pence) / 100).toFixed(2)} ·{" "}
        {report.execution.observed_failed} failed/cancelled. These are processor
        results, separate from team authorisations.
      </p>
      <h2>Measurement scope</h2>
      <ul>
        {report.limitations.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </>
  );
}
