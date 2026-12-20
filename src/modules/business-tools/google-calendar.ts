import "server-only";
import { createHash } from "node:crypto";
import type { Tokens } from "./oauth";
import { providerJson } from "./oauth";
import type { ExportBooking } from "./calendars";

export const googleListScope =
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly";
export function googleEventsUrl(tokens: Tokens) {
  return `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(tokens.google?.calendarId || "primary")}/events`;
}
export type GoogleCalendarChoice = {
  id: string;
  summary: string;
  timeZone: string;
  accessRole: string;
  primary?: boolean;
  availabilityOnly?: boolean;
};
export async function googleCalendars(
  tokens: Tokens,
  includeAvailability = false,
): Promise<GoogleCalendarChoice[]> {
  const calendars: GoogleCalendarChoice[] = [];
  let page = "";
  for (let i = 0; i < 10; i++) {
    const query = new URLSearchParams({
      maxResults: "250",
      fields: "items(id,summary,timeZone,accessRole,primary),nextPageToken",
      minAccessRole:
        tokens.google?.write && !includeAvailability ? "writer" : "reader",
    });
    if (page) query.set("pageToken", page);
    const data = await providerJson(
      `https://www.googleapis.com/calendar/v3/users/me/calendarList?${query}`,
      { headers: { Authorization: `Bearer ${tokens.accessToken}` } },
    );
    if (!Array.isArray(data.items)) throw Error("SYNC_FAILED");
    for (const item of data.items) {
      if (
        typeof item.id !== "string" ||
        typeof item.summary !== "string" ||
        typeof item.timeZone !== "string"
      )
        throw Error("SYNC_FAILED");
      if (!["reader", "writer", "owner"].includes(item.accessRole)) continue;
      const availabilityOnly =
        tokens.google?.write && item.accessRole === "reader";
      if (availabilityOnly && !includeAvailability) continue;
      calendars.push({
        ...(availabilityOnly ? { availabilityOnly: true } : {}),
        id: item.id,
        summary: item.summary,
        timeZone: item.timeZone,
        accessRole: item.accessRole,
        primary: item.primary === true,
      });
    }
    page = data.nextPageToken || "";
    if (!page) return calendars;
  }
  throw Error("SYNC_FAILED");
}
export function googleAccountLabel(calendarId: string) {
  return `Google Calendar · ${createHash("sha256").update(calendarId).digest("hex").slice(0, 24)}`;
}

// Only marked GLOHAUS events may be changed, including recovery after an ambiguous POST.
export async function exportGoogleBooking(
  tokens: Tokens,
  booking: ExportBooking,
  eventId?: string,
) {
  const base = googleEventsUrl(tokens);
  const stableId = `gh${booking.id.replaceAll("-", "")}`;
  const id = eventId || stableId;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${tokens.accessToken}`,
    "Content-Type": "application/json",
  };
  const send = (url: string, init: RequestInit) =>
    fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  const check = (response: Response) => {
    if (!response.ok)
      throw Error(
        [401, 403].includes(response.status)
          ? "RECONNECT_REQUIRED"
          : "SYNC_FAILED",
      );
  };
  const owned = async () => {
    const response = await send(`${base}/${encodeURIComponent(id)}`, {
      headers,
    });
    if ([404, 410].includes(response.status)) return null;
    check(response);
    const event = await response.json();
    if (
      event.extendedProperties?.private?.glohausBooking !== booking.id ||
      event.extendedProperties?.private?.glohausSource !== "glohaus.shop" ||
      typeof event.etag !== "string"
    )
      throw Error("GOOGLE_EVENT_NOT_OWNED");
    return event;
  };
  const cancelled = !["confirmed", "completed"].includes(booking.status);
  if (cancelled) {
    const existing = await owned();
    if (!existing) return null;
    const response = await send(`${base}/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { ...headers, "If-Match": existing.etag },
    });
    if (![404, 410].includes(response.status)) check(response);
    return null;
  }
  const body = {
    summary: "GLOHAUS appointment",
    visibility: "private",
    transparency: "opaque",
    start: { dateTime: new Date(booking.starts_at).toISOString() },
    end: { dateTime: new Date(booking.ends_at).toISOString() },
    extendedProperties: {
      private: { glohausBooking: booking.id, glohausSource: "glohaus.shop" },
    },
  };
  async function patch(existing: { etag: string }) {
    const response = await send(`${base}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { ...headers, "If-Match": existing.etag },
      body: JSON.stringify(body),
    });
    check(response);
    const result = await response.json();
    if (result.id !== id) throw Error("SYNC_FAILED");
    return id;
  }
  if (eventId) {
    const existing = await owned();
    if (existing) return patch(existing);
    // A deleted event may retain a Google tombstone. Fail safely rather than create duplicates.
    throw Error("GOOGLE_EVENT_REMOVED");
  }
  const response = await send(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ ...body, id: stableId }),
  });
  if (response.status === 409) {
    const existing = await owned();
    if (!existing) throw Error("SYNC_FAILED");
    return patch(existing);
  }
  check(response);
  const result = await response.json();
  if (result.id !== stableId) throw Error("SYNC_FAILED");
  return stableId;
}

// DATE boundaries are local midnight in the selected calendar, including DST.
export function googleDateBoundary(date: string, zone: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("SYNC_FAILED");
  const target = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(target)) throw Error("SYNC_FAILED");
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  let instant = target;
  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(instant).map((p) => [p.type, p.value]),
    );
    const local = Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day,
      +parts.hour,
      +parts.minute,
      +parts.second,
    );
    if (local === target) return new Date(instant).toISOString();
    instant += target - local;
  }
  throw Error("FEED_UNSUPPORTED"); // A calendar date with no local midnight cannot be guessed.
}
