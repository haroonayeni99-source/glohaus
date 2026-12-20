"use client";
import { ActionLoading } from "@/components/loading-system";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Choice = {
  id: string;
  summary: string;
  timeZone: string;
  availabilityOnly?: boolean;
};
export function ProviderCalendarSelection({
  id,
  provider,
}: {
  id: string;
  provider: "Google" | "Outlook";
}) {
  const router = useRouter();
  const [calendars, setCalendars] = useState<Choice[]>([]);
  const [selected, setSelected] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const endpoint =
    "/api/v1/professional/connections/" + provider.toLowerCase() + "/calendars";
  const targets = calendars.filter((c) => !c.availabilityOnly);
  const missing = extras.filter((key) => !calendars.some((c) => c.id === key));
  const eligible = targets.some((c) => c.id === selected);
  const extraChoices = calendars.filter((c) => c.id !== selected);

  async function load() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(endpoint + "?id=" + encodeURIComponent(id), {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw Error();
      setCalendars(data.calendars);
      setSelected(data.selected || "");
      setSaved(Boolean(data.selected));
      setExtras(data.availabilityIds ?? []);
      setDirty(false);
      if (
        !data.calendars.some(
          (c: Choice) =>
            !c.availabilityOnly && (!data.selected || c.id === data.selected),
        )
      )
        setNotice(
          "No eligible target calendar found. Check your permissions and reconnect the original account.",
        );
    } catch {
      setCalendars([]);
      setNotice(
        "Could not load calendars. Wait for any running sync, then try again or reconnect " +
          provider +
          ".",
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
        body: JSON.stringify({
          id,
          calendarId: selected,
          ...(saved || extras.length ? { availabilityIds: extras } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error();
      setSaved(true);
      setDirty(false);
      setNotice(
        data.failed
          ? "Calendar settings saved. Sync needs attention. Check the connection status."
          : "Calendar settings saved. Check the latest sync status below.",
      );
      router.refresh();
    } catch {
      setNotice(
        "Could not confirm your calendar settings. Reload your calendars and check the selection before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => void load()}>
        <ActionLoading busy={busy}>
          {busy ? "Working…" : "Choose or view " + provider + " calendar"}
        </ActionLoading>
      </button>
      {targets.length > 0 && (
        <div>
          <label>
            Calendar to synchronise{" "}
            <select
              aria-label={provider + " calendar to synchronise"}
              disabled={busy || saved}
              value={selected}
              onChange={(e) => {
                const value = e.target.value;
                setSelected(value);
                setExtras((previous) =>
                  previous.filter((key) => key !== value),
                );
              }}
            >
              <option value="">Select a calendar</option>
              {targets.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.summary} ({c.timeZone})
                </option>
              ))}
            </select>
          </label>
          <p>
            This calendar is fixed after selection to protect existing events.
            Only this calendar receives appointments if you enable export.
            Customers cannot see private event names.
          </p>
          {eligible && (extraChoices.length > 0 || missing.length > 0) && (
            <fieldset
              style={{ minWidth: 0, overflowWrap: "anywhere" }}
              disabled={busy}
            >
              <legend>Additional calendars for busy times</legend>
              <p>
                Choose up to four. Busy times on any selected calendar block
                availability once synced.
              </p>
              {extraChoices.map((c) => (
                <label className="business-check" key={c.id}>
                  <input
                    type="checkbox"
                    checked={extras.includes(c.id)}
                    disabled={!extras.includes(c.id) && extras.length >= 4}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setExtras((previous) =>
                        checked
                          ? [...previous, c.id]
                          : previous.filter((key) => key !== c.id),
                      );
                      setDirty(true);
                      setNotice("");
                    }}
                  />
                  {c.summary}
                </label>
              ))}
              {missing.length > 0 && (
                <div>
                  <p>
                    Access to {missing.length} additional calendar(s) is
                    unavailable. Restore access or remove them to stop checking
                    their busy times.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setExtras(extras.filter((key) => !missing.includes(key)));
                      setDirty(true);
                    }}
                  >
                    Remove unavailable calendars
                  </button>
                </div>
              )}
            </fieldset>
          )}
          {(!saved || dirty) && (
            <button
              type="button"
              disabled={busy || !eligible || missing.length > 0}
              onClick={() => void save()}
            >
              <ActionLoading busy={busy}>
                {saved ? "Save availability calendars" : "Use this calendar"}
              </ActionLoading>
            </button>
          )}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
