"use client";
import { useState } from "react";
import type { ResolutionMessages } from "@/modules/resolution-centre/domain";
export function ResolutionEvidence({
  caseKey,
  owner,
}: {
  caseKey: string;
  owner: boolean;
}) {
  const [data, setData] = useState<ResolutionMessages | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [uncertain, setUncertain] = useState(false);
  async function reload() {
    setBusy(true);
    setMessage("");
    try {
      const query = new URLSearchParams({ caseKey, owner: owner ? "1" : "0" });
      const response = await fetch("/api/v1/resolution-centre?" + query, {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error();
      setData(await response.json());
      setUncertain(false);
      return true;
    } catch {
      setMessage("Evidence could not be loaded. Refresh to try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !data && !busy) void reload();
      }}
    >
      <summary>Case evidence and requests</summary>
      {data?.messages.map((item) => (
        <article key={item.id}>
          <p>
            {item.actor_kind} ·{" "}
            {item.kind === "request"
              ? "Evidence requested"
              : "Evidence submitted"}{" "}
            ·{" "}
            {new Date(item.created_at).toLocaleString("en-GB", {
              timeZone: "Europe/London",
            })}{" "}
            (UK)
          </p>
          <p>{item.body}</p>
        </article>
      ))}
      {data && !data.messages.length && <p>No evidence messages yet.</p>}
      <button type="button" disabled={busy} onClick={() => void reload()}>
        Refresh evidence
      </button>
      {data?.canSubmit && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || uncertain) return;
            const form = e.currentTarget;
            const body = String(new FormData(form).get("body") ?? "");
            setBusy(true);
            setMessage("");
            try {
              const response = await fetch("/api/v1/resolution-centre", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  caseKey,
                  body,
                  requestEvidence: data.canRequest,
                }),
                signal: AbortSignal.timeout(30000),
              });
              if (!response.ok) {
                setMessage(
                  "The case may have changed or this action is unavailable. Refresh the evidence before trying again.",
                );
                setUncertain(true);
                return;
              }
              form.reset();
              const refreshed = await reload();
              setUncertain(!refreshed);
              setMessage(
                refreshed
                  ? "Evidence saved."
                  : "Evidence saved, but records could not be refreshed. Refresh before sending again.",
              );
            } catch {
              setUncertain(true);
              setMessage(
                "The result could not be confirmed. Refresh and check the current evidence before sending again.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            {data.canRequest
              ? "Evidence needed"
              : "Evidence and private references"}
            <textarea
              name="body"
              required
              minLength={5}
              maxLength={2000}
              disabled={busy || uncertain}
            />
          </label>
          <p>
            Use private references. Keep bank details, identity documents and
            passwords out of case messages.
          </p>
          <button disabled={busy || uncertain}>
            {data.canRequest ? "Request evidence" : "Submit evidence"}
          </button>
        </form>
      )}
      <p role="status">{busy ? "Loading…" : message}</p>
    </details>
  );
}
