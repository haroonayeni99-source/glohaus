"use client";
import { ActionLoading } from "@/components/loading-system";
import { useState } from "react";
export function RebookingPreference({
  professionalId,
  enabled,
  days,
}: {
  professionalId: string;
  enabled: boolean;
  days: number;
}) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const f = new FormData(e.currentTarget);
        try {
          const r = await fetch("/api/v1/rebooking", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              professionalId,
              enabled: f.get("enabled") === "on",
              intervalDays: Number(f.get("days")),
            }),
          });
          if (!r.ok) throw Error("Could not update reminders. Try again.");
          setNotice("Your reminder preference was saved.");
        } catch (e) {
          setNotice((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <input name="enabled" type="checkbox" defaultChecked={enabled} /> I want
        optional rebooking reminders from this professional.
      </label>
      <label>
        Remind me after
        <select name="days" defaultValue={days}>
          {[14, 28, 42, 56, 84].map((d) => (
            <option key={d} value={d}>
              {d} days
            </option>
          ))}
        </select>
      </label>
      <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
        Save reminder choice
      </ActionLoading></button>
      <p role="status">{notice}</p>
    </form>
  );
}
