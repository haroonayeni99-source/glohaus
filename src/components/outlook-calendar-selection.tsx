"use client";
import { ActionLoading } from "@/components/loading-system";
import { useState } from "react";
import { useRouter } from "next/navigation";
type Choice = { id: string; summary: string; timeZone: string };
export function OutlookCalendarSelection({ id }: { id: string }) {
  const router = useRouter();
  const [calendars, setCalendars] = useState<Choice[]>([]);
  const [selected, setSelected] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const endpoint = "/api/v1/professional/connections/outlook/calendars";
  async function load() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`${endpoint}?id=${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw Error();
      setCalendars(data.calendars);
      setSelected(data.selected || "");
      setSaved(Boolean(data.selected));
      if (!data.calendars.length)
        setNotice(
          "No eligible calendars found. Reconnect and grant the requested calendar permissions.",
        );
    } catch {
      setNotice(
        "Could not load calendars. Wait for any running sync, then try again or reconnect Outlook.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, calendarId: selected }),
      });
      const data = await response.json();
      if (!response.ok) throw Error();
      setSaved(true);
      setNotice(
        data.failed
          ? "Calendar selected. The first sync needs attention; check the connection status."
          : "Calendar selected. Check the latest sync status below.",
      );
      router.refresh();
    } catch {
      setNotice(
        "Could not select this calendar. Try again. If you previously exported bookings, reconnecting may require support to restore the original calendar safely.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => void load()}>
        <ActionLoading busy={Boolean(busy)}>
          {busy ? "Working…" : "Choose or view Outlook calendar"}
        </ActionLoading>
      </button>
      {calendars.length > 0 && (
        <div>
          <label>
            Calendar to synchronise{" "}
            <select
              aria-label="Outlook calendar to synchronise"
              disabled={busy || saved}
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Select a calendar</option>
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.summary} ({c.timeZone})
                </option>
              ))}
            </select>
          </label>
          {!saved && (
            <button
              type="button"
              disabled={busy || !selected}
              onClick={() => void save()}
            >
              <ActionLoading busy={Boolean(busy)}>
                Use this calendar
              </ActionLoading>
            </button>
          )}
          <p>
            This calendar is fixed after selection to protect existing events.
            Only this calendar blocks availability. Choose one that contains
            your commitments. GLOHAUS never displays personal event names to
            customers.
          </p>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
