"use client";
import { useState } from "react";
export function AcceptAdminInvitation({ id }: { id: string }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  return (
    <>
      <p>
        Acceptance requires the invited account and recent multi-factor
        authentication. You receive only the permissions selected by the Owner.
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await fetch("/api/v1/account/admin-invitations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id }),
            });
            const data = await r.json();
            setMessage(
              r.ok
                ? "Invitation accepted. Sign in again before opening administrative tools."
                : data.error?.code === "MFA_REQUIRED"
                  ? "Complete multi-factor authentication, then retry."
                  : "Invitation is unavailable, expired or does not match this account.",
            );
          } catch {
            setMessage(
              "Acceptance could not be confirmed. Reload before retrying.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        Accept Admin invitation
      </button>
      <p role="status">{message}</p>
    </>
  );
}
