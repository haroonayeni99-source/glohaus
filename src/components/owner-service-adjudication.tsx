"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
type Case = { id: string; kind: string; originalId: string };
export function OwnerServiceAdjudication() {
  const [cases, setCases] = useState<Case[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const key = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    void fetch("/api/v1/payment-complaints?owner=1")
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = (await response.json()) as Case[];
        if (active) setCases(data.filter((c) => c.kind === "booking"));
      })
      .catch(() => {
        if (active)
          setMessage("Bound complaint evidence is currently unavailable.");
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget),
      evidence = cases.find((c) => c.id === form.get("caseId")),
      amount = String(form.get("amount"));
    if (!evidence || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
      setMessage("Choose an original bound case and a valid GBP amount.");
      return;
    }
    const [pounds, pence = ""] = amount.split(".");
    const amountPence = Number(pounds) * 100 + Number(pence.padEnd(2, "0"));
    key.current ??= crypto.randomUUID();
    setBusy(true);
    try {
      const response = await fetch(
        "/api/v1/admin/service-refunds/adjudications",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestId: key.current,
            bookingId: evidence.originalId,
            caseId: evidence.id,
            amountPence,
            reason: form.get("reason"),
          }),
        },
      );
      if (!response.ok) throw Error();
      const outcome = (await response.json()) as { status: string };
      setSaved(true);
      if (outcome.status === "failed") {
        setMessage(
          "The provider reports this refund failed. This request remains reserved for reconciliation; do not create a replacement until the outcome is resolved.",
        );
        return;
      }
      setMessage(
        "The adjudication request was processed. Provider confirmation may still be pending. Repeating this request reconciles the same refund.",
      );
    } catch {
      setMessage(
        "Unable to confirm this adjudication. Retry the unchanged request to reconcile it; do not submit another request for the same remedy.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>Owner service refund adjudication</h2>
      <p>
        Review actual complaint and service evidence before authorising a
        specific remedy. This action does not establish automatic return
        eligibility or a new return deadline. GLOHAUS funds the customer refund
        from platform operating capital; it does not authorise provider debt,
        reversal or recovery from unrelated earnings.
      </p>
      <form onSubmit={(e) => void submit(e)}>
        <label>
          Original complaint evidence
          <select name="caseId" required>
            <option value="">Choose an account-bound service case</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.originalId} — case {c.id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Refund amount in GBP
          <input
            name="amount"
            inputMode="decimal"
            required
            pattern="[0-9]+(\.[0-9]{1,2})?"
          />
        </label>
        <label>
          Evidence reviewed and reason for this remedy
          <textarea name="reason" minLength={10} maxLength={500} required />
        </label>
        <button disabled={busy}>
          {saved ? "Reconcile this refund" : "Authorise this specific refund"}
        </button>
        {saved && (
          <button
            type="reset"
            onClick={() => {
              key.current = null;
              setSaved(false);
              setMessage(
                "A new adjudication requires a separate reviewed remedy.",
              );
            }}
          >
            Start a separate adjudication
          </button>
        )}
      </form>
      <p role="status">{message}</p>
    </section>
  );
}
