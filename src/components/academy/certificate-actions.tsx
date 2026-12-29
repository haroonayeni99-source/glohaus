"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function IssueCertificate({ bookingId }: { bookingId: string }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMessage("");
          try {
            const r = await fetch("/api/v1/academy/certificates", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "issue", booking_id: bookingId }),
            });
            if (!r.ok) {
              setMessage(
                "A certificate requires confirmed attendance and completion evidence. External qualifications are issued by their awarding body.",
              );
              return;
            }
            const result = await r.json();
            if (
              typeof result.id === "string" &&
              /^[0-9a-f-]{36}$/i.test(result.id)
            ) {
              router.push("/account/certificates/" + result.id);
            } else {
              throw new Error("Missing certificate confirmation");
            }
          } catch {
            setMessage("Certificate could not be confirmed. Please refresh.");
          } finally {
            setBusy(false);
          }
        }}
      >
        View your certificate
      </button>
      <p role="status">{message}</p>
    </>
  );
}
export function PrintCertificate() {
  return (
    <button type="button" onClick={() => window.print()}>
      Print / Save as PDF
    </button>
  );
}
export function RevokeCertificate({
  id,
  delegated = false,
}: {
  id: string;
  delegated?: boolean;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const v = new FormData(e.currentTarget);
        setBusy(true);
        try {
          const response = await fetch("/api/v1/academy/certificates", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "revoke",
              id,
              reason: v.get("reason"),
            }),
          });
          setMessage(
            response.ok
              ? "Certificate revoked. Refresh to see status."
              : "Could not revoke certificate.",
          );
        } catch {
          setMessage("Could not confirm the decision.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Reason for revocation
        <textarea
          name="reason"
          required
          minLength={delegated ? 10 : 5}
          maxLength={500}
        />
      </label>
      <button disabled={busy}>Revoke certificate</button>
      <p role="status">{message}</p>
    </form>
  );
}
