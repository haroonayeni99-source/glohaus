"use client";
import { useState } from "react";
import type { ReminderControls } from "@/modules/notifications/rebooking-controls";
export function RebookingAutomationControls({
  owner,
  data,
}: {
  owner: boolean;
  data: ReminderControls;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const path = owner
    ? "/api/v1/admin/rebooking-automation"
    : "/api/v1/professional/rebooking-automation";
  async function save(payload: unknown) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(path, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw Error("Could not save reminder settings. Try again.");
      setMessage("Reminder settings saved.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <form
        className="editor-form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void save(
            owner
              ? {
                  enabled: f.get("enabled") === "on",
                  dailyCap: Number(f.get("daily")),
                  monthlyCap: Number(f.get("monthly")),
                  reason: String(f.get("reason")),
                }
              : {
                  action: "settings",
                  paused: f.get("paused") === "on",
                  minimumDays: Number(f.get("days")),
                },
          );
        }}
      >
        {owner ? (
          <>
            <label>
              <input
                name="enabled"
                type="checkbox"
                defaultChecked={data.enabled}
              />
              Allow optional reminder preparation
            </label>
            <label>
              Daily reminder cap
              <input
                name="daily"
                type="number"
                min={0}
                max={500}
                required
                defaultValue={data.daily_cap}
              />
            </label>
            <label>
              Monthly reminder cap
              <input
                name="monthly"
                type="number"
                min={0}
                max={5000}
                required
                defaultValue={data.monthly_cap}
              />
            </label>
            <label>
              Reason for this decision
              <textarea name="reason" required minLength={10} maxLength={500} />
            </label>
          </>
        ) : (
          <>
            <label>
              <input
                name="paused"
                type="checkbox"
                defaultChecked={data.paused}
              />
              Pause my optional rebooking reminders
            </label>
            <label>
              Default minimum days after a visit
              <input
                name="days"
                type="number"
                required
                min={14}
                max={180}
                defaultValue={data.minimum_days}
              />
            </label>
          </>
        )}
        <button className="button" disabled={busy}>
          {busy ? "Saving…" : "Save reminder settings"}
        </button>
      </form>
      {!owner &&
        data.services?.map((s) => (
          <form
            key={s.id}
            className="editor-form"
            onSubmit={(e) => {
              e.preventDefault();
              const value = new FormData(e.currentTarget).get("days");
              void save({
                action: "service",
                id: s.id,
                minimumDays: value ? Number(value) : null,
              });
            }}
          >
            <label>
              {s.name}: minimum days
              <input
                name="days"
                type="number"
                min={14}
                max={180}
                defaultValue={s.minimum_days ?? ""}
                placeholder="Use my default"
              />
            </label>
            <button className="button" disabled={busy}>
              Save service interval
            </button>
          </form>
        ))}
      <p role="status">{message}</p>
    </>
  );
}
