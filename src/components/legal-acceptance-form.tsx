"use client";
import Link from "@/components/branded-link";
import { useState } from "react";
import { ActionLoading } from "./loading-system";
import { policyVersion } from "@/modules/legal/identity";
export function LegalAcceptanceForm({
  professional,
}: {
  professional: boolean;
}) {
  const [document, setDocument] = useState("terms");
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setNotice("");
        try {
          const response = await fetch("/api/v1/account/legal-acceptance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              document: f.get("document"),
              version: policyVersion,
              accepted: f.get("accepted") === "on",
              adultConfirmed: f.get("adultConfirmed") === "on",
            }),
          });
          if (!response.ok) throw Error();
          setNotice("Your acceptance was recorded.");
        } catch {
          setNotice(
            "Acceptance could not be recorded. Your choices are preserved; please try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Document
        <select
          name="document"
          value={document}
          onChange={(e) => setDocument(e.target.value)}
        >
          <option value="terms">General Terms</option>
          {professional && (
            <>
              <option value="professional-terms">Professional Terms</option>
              <option value="data-processing">Data processing terms</option>
            </>
          )}
        </select>
      </label>
      <p>
        <Link href="/terms" target="_blank">
          Read General Terms
        </Link>
        {professional && (
          <>
            {" "}
            ·{" "}
            <Link href="/professional-terms" target="_blank">
              Professional Terms
            </Link>{" "}
            ·{" "}
            <Link href="/data-processing" target="_blank">
              Data processing terms
            </Link>
          </>
        )}
      </p>
      <label>
        <input type="checkbox" name="accepted" required />I have read and accept
        the selected document, version {policyVersion}.
      </label>
      {professional && (
        <label>
          <input
            type="checkbox"
            name="adultConfirmed"
            required={document === "professional-terms"}
          />
          I confirm I am 18 or over (required for Professional Terms).
        </label>
      )}
      <p>
        Privacy information is available in the{" "}
        <Link href="/privacy">Privacy Policy</Link>. This agreement does not opt
        you into marketing, optional analytics, health-data sharing or
        third-party connections.
      </p>
      <button className="button" disabled={busy}>
        <ActionLoading busy={busy}>
          {busy ? "Recording…" : "Record acceptance"}
        </ActionLoading>
      </button>
      <p role="status">{notice}</p>
    </form>
  );
}
