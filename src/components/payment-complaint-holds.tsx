"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
type Case = {
  id: string;
  kind: string;
  originalId: string;
  reason: string;
  status: string;
  createdAt: string;
  releaseReason?: string;
  proceedsPence: number;
};
export function PaymentComplaintHolds({ owner = false }: { owner?: boolean }) {
  const [cases, setCases] = useState<Case[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fetch(
        `/api/v1/payment-complaints${owner ? "?owner=1" : ""}`,
      );
      if (!r.ok) throw Error();
      setCases(await r.json());
    } catch {
      setMessage("Complaint records are currently unavailable.");
    }
  }, [owner]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    const form = event.currentTarget,
      data = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/payment-complaints", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          id
            ? { id, reason: data.get("reason") }
            : {
                kind: data.get("kind"),
                originalId: data.get("originalId"),
                reason: data.get("reason"),
              },
        ),
      });
      if (!response.ok) throw Error();
      const outcome = (await response.json()) as { status: string };
      form.reset();
      setMessage(
        id
          ? "Review hold released. The decision is recorded in audit history."
          : outcome.status === "released"
            ? "This purchase already has a resolved complaint. The existing Owner decision is shown below; no new hold was created."
            : "Complaint recorded against your original purchase. Your case will be reviewed.",
      );
      await load();
    } catch {
      setMessage(
        "Unable to save. Check the original reference and your access, then try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="payment-complaints-heading">
      <h2 id="payment-complaints-heading">Purchase complaints</h2>
      <p>
        Complaints are linked to the signed-in purchaser’s original booking or
        order. Eligible professional proceeds remain under review until the
        Owner resolves the hold. A complaint does not automatically authorise a
        refund or recover funds already paid to a bank.
      </p>
      {!owner && (
        <form onSubmit={(e) => void submit(e)}>
          <label>
            Purchase type
            <select name="kind">
              <option value="booking">Service booking</option>
              <option value="order">Product order</option>
            </select>
          </label>
          <label>
            Original booking or order reference
            <input name="originalId" required minLength={36} maxLength={36} />
          </label>
          <label>
            Explain the issue
            <textarea name="reason" required minLength={10} maxLength={2000} />
          </label>
          <button disabled={busy}>Submit complaint</button>
        </form>
      )}
      <p role="status">{message}</p>
      {cases.length === 0 ? (
        <p>No complaint records to show.</p>
      ) : (
        <>
          <p>Showing the latest 100 accessible complaints.</p>
          <ul>
            {cases.map((item) => (
              <li key={item.id}>
                <p>
                  <strong>
                    {item.kind === "booking"
                      ? "Service booking"
                      : "Product order"}{" "}
                    {item.originalId}
                  </strong>{" "}
                  —{" "}
                  {item.status === "under_review"
                    ? "Under review"
                    : "Hold released"}
                </p>
                <p>{item.reason}</p>
                <p>
                  Submitted {new Date(item.createdAt).toLocaleString("en-GB")}
                </p>
                {item.releaseReason && (
                  <p>Owner decision: {item.releaseReason}</p>
                )}
                {owner && item.status === "under_review" && (
                  <form onSubmit={(e) => void submit(e, item.id)}>
                    <label>
                      Explain the release decision
                      <textarea
                        name="reason"
                        minLength={10}
                        maxLength={2000}
                        required
                      />
                    </label>
                    <button disabled={busy}>Resolve and release hold</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
