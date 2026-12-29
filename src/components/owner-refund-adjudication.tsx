"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
type Case = { id: string; kind: string; originalId: string };
export function OwnerRefundAdjudication({
  kind,
}: {
  kind: "order" | "booking";
}) {
  const [cases, setCases] = useState<Case[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  type Instruction = {
    requestId: string;
    orderId?: string;
    bookingId?: string;
    caseId: string;
    amountPence: number;
    reason: string;
  };
  const instruction = useRef<Instruction | null>(null);
  const sending = useRef(false);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    let active = true;
    void fetch("/api/v1/payment-complaints?owner=1")
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = (await response.json()) as Case[];
        if (active) setCases(data.filter((c) => c.kind === kind));
      })
      .catch(() => {
        if (active)
          setMessage("Bound complaint evidence is currently unavailable.");
      });
    return () => {
      active = false;
    };
  }, [kind]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    // A disabled fieldset is excluded from FormData. Reconciliation must
    // replay the complete immutable instruction, never the editable form.
    if (!instruction.current) {
      const form = new FormData(event.currentTarget),
        evidence = cases.find((c) => c.id === form.get("caseId")),
        amount = String(form.get("amount"));
      if (!evidence || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
        setMessage("Choose an original bound case and a valid GBP amount.");
        return;
      }
      const [pounds, pence = ""] = amount.split(".");
      const amountPence = Number(pounds) * 100 + Number(pence.padEnd(2, "0"));
      const reason = String(form.get("reason") ?? "").trim();
      if (
        !Number.isSafeInteger(amountPence) ||
        amountPence <= 0 ||
        amountPence > 2147483647 ||
        reason.length < 10 ||
        reason.length > 500
      ) {
        setMessage(
          "Enter a positive refund in pounds and pence and a reason of at least 10 characters.",
        );
        return;
      }
      instruction.current = {
        requestId: crypto.randomUUID(),
        ...(kind === "order"
          ? { orderId: evidence.originalId }
          : { bookingId: evidence.originalId }),
        caseId: evidence.id,
        amountPence,
        reason,
      };
    }
    sending.current = true;
    setBusy(true);
    setSaved(true);
    setMessage("");
    try {
      const response = await fetch(
        kind === "order"
          ? "/api/v1/admin/product-refunds/adjudications"
          : "/api/v1/admin/service-refunds/adjudications",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(instruction.current),
        },
      );
      if (!response.ok) throw Error();
      const outcome = await response.json();
      if (
        outcome?.saved !== true ||
        ![
          "queued",
          "pending",
          "succeeded",
          "failed",
          "canceled",
          "requires_action",
        ].includes(outcome.status)
      )
        throw Error();
      if (outcome.status === "succeeded") {
        setConfirmed(true);
        setMessage(
          "The provider confirmed this specific refund. Do not repeat it.",
        );
        return;
      }
      if (outcome.status === "failed" || outcome.status === "canceled") {
        setMessage(
          "The provider reports this refund failed or was cancelled. This request remains reserved for reconciliation; do not create a replacement until the outcome is resolved.",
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
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>
        Owner {kind === "order" ? "product" : "service"} refund adjudication
      </h2>
      <p>
        Review actual complaint and {kind === "order" ? "return" : "service"}{" "}
        evidence before authorising a specific remedy. This action does not
        establish automatic return eligibility or a new return deadline. GLOHAUS
        funds the customer refund from platform operating capital; it does not
        authorise provider debt, reversal or recovery from unrelated earnings.
      </p>
      <form onSubmit={(e) => void submit(e)}>
        <fieldset disabled={saved || busy}>
          <label>
            Original complaint evidence
            <select name="caseId" required>
              <option value="">
                Choose an account-bound{" "}
                {kind === "order" ? "product" : "service"} case
              </option>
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
        </fieldset>
        <button disabled={busy}>
          {saved ? "Reconcile this refund" : "Authorise this specific refund"}
        </button>
        {confirmed && (
          <button
            disabled={busy}
            type="reset"
            onClick={() => {
              if (sending.current) return;
              instruction.current = null;
              setConfirmed(false);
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
