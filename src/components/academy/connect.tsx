"use client";
import { useEffect, useState } from "react";
import { useAcademy } from "./shared";
type Status = {
  started: boolean;
  transfersEnabled: boolean;
  payoutsEnabled: boolean;
  due: string[];
};
export function TrainerPayments() {
  const { data, preview } = useAcademy();
  const [status, setStatus] = useState<Status | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (preview || !data.paymentsEnabled) return;
    const controller = new AbortController();
    fetch("/api/academy/connect", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (!controller.signal.aborted) setStatus(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage(
            "Payment setup status is unavailable. Refresh to check again.",
          );
      });
    return () => controller.abort();
  }, [data.paymentsEnabled, preview]);
  if (preview || !data.paymentsEnabled)
    return <p>Trainer payment setup is currently unavailable.</p>;
  return (
    <section>
      <h3>Trainer payments</h3>
      <p>
        {status?.transfersEnabled
          ? "Stripe transfers enabled."
          : "Complete Stripe’s identity and bank checks to receive eligible earnings."}{" "}
        {status?.payoutsEnabled
          ? "Bank payouts enabled."
          : "Bank payouts are not yet confirmed."}
      </p>
      {!!status?.due.length && (
        <ul>
          {status.due.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setMessage("");
          try {
            const response = await fetch("/api/academy/connect", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ accepted: true }),
              signal: AbortSignal.timeout(30000),
            });
            if (!response.ok) throw Error();
            const result = await response.json();
            const target = new URL(result.url);
            if (
              target.origin !== "https://connect.stripe.com" ||
              target.username ||
              target.password
            )
              throw Error();
            window.location.assign(target.href);
          } catch {
            setMessage(
              "Setup could not be confirmed. Refresh before retrying, or contact support if the problem continues.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          <input type="checkbox" required disabled={busy} />I will complete
          Stripe’s checks and accept its applicable agreement myself.
        </label>
        <button disabled={busy || !status}>
          {busy
            ? "Opening Stripe…"
            : status?.started
              ? "Continue Stripe setup"
              : "Set up trainer payments"}
        </button>
      </form>
      <p role="status">{message}</p>
    </section>
  );
}
