import "server-only";
import { exportOutlookBooking } from "./outlook-calendar";
import {
  googleEventsUrl,
  googleDateBoundary,
  exportGoogleBooking,
} from "./google-calendar";
import type { Provider } from "./domain";
import type { Tokens } from "./oauth";
import { providerJson } from "./oauth";
import { fetchFeed, parseFeed, type ExternalBusy } from "./ics";
function bearer(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}
export async function calendarBusy(
  provider: Provider,
  tokens: Tokens,
  start: string,
  end: string,
  exportedIds: Set<string>,
): Promise<ExternalBusy[]> {
  if (provider === "ics")
    return parseFeed(
      await fetchFeed(tokens.feedUrl!),
      Date.parse(start),
      Date.parse(end),
    );
  const results: ExternalBusy[] = [];
  if (provider === "google") {
    const base = new URL(googleEventsUrl(tokens));
    base.search = new URLSearchParams({
      timeMin: start,
      timeMax: end,
      singleEvents: "true",
      maxResults: "1000",
      fields: "items(id,status,transparency,start,end),nextPageToken,timeZone",
    }).toString();
    let page = "";
    for (let i = 0; i < 10; i++) {
      if (page) base.searchParams.set("pageToken", page);
      const data = await providerJson(base.toString(), {
        headers: bearer(tokens.accessToken),
      });
      if (!Array.isArray(data.items)) throw Error("SYNC_FAILED");
      for (const item of data.items) {
        if (
          item.status === "cancelled" ||
          item.transparency === "transparent" ||
          exportedIds.has(item.id)
        )
          continue;
        const from = googleTime(item.start, data.timeZone),
          to = googleTime(item.end, data.timeZone);
        results.push({
          key: String(item.id).slice(0, 256),
          start: from,
          end: to,
        });
      }
      page = data.nextPageToken || "";
      if (!page) return results;
    }
  } else if (provider === "outlook") {
    const viewPath = tokens.outlook?.calendarId
      ? `/v1.0/me/calendars/${encodeURIComponent(tokens.outlook.calendarId)}/calendarView`
      : "/v1.0/me/calendarView";
    let next =
      `https://graph.microsoft.com${viewPath}?` +
      new URLSearchParams({
        startDateTime: start,
        endDateTime: end,
        $top: "1000",
        $select: "id,start,end,showAs,isCancelled",
      });
    for (let i = 0; i < 10; i++) {
      const url = new URL(next);
      if (
        url.origin !== "https://graph.microsoft.com" ||
        url.pathname !== viewPath
      )
        throw Error("SYNC_FAILED");
      const data = await providerJson(url.toString(), {
        headers: {
          ...bearer(tokens.accessToken),
          Prefer: 'outlook.timezone="UTC"',
        },
      });
      if (!Array.isArray(data.value)) throw Error("SYNC_FAILED");
      for (const item of data.value) {
        if (
          item.isCancelled ||
          item.showAs === "free" ||
          exportedIds.has(item.id)
        )
          continue;
        results.push({
          key: item.id,
          start: outlookTime(item.start),
          end: outlookTime(item.end),
        });
      }
      next = data["@odata.nextLink"] || "";
      if (!next) return results;
    }
  }
  throw Error("SYNC_FAILED"); // Never replace a snapshot with incomplete pagination.
}
function googleTime(
  value: { dateTime?: string; date?: string; timeZone?: string },
  calendarZone?: string,
) {
  if (value?.dateTime && Number.isFinite(Date.parse(value.dateTime)))
    return new Date(value.dateTime).toISOString();
  // Google DATE boundaries use the calendar timezone; require it instead of guessing.
  if (value?.date) {
    const zone = value.timeZone || calendarZone;
    if (!zone) throw Error("FEED_UNSUPPORTED");
    return googleDateBoundary(value.date, zone);
  }
  throw Error("SYNC_FAILED");
}
function outlookTime(value: { dateTime: string; timeZone: string }) {
  if (!value?.dateTime || !["UTC", "Etc/UTC"].includes(value.timeZone))
    throw Error("SYNC_FAILED");
  return new Date(
    /[zZ]|[+-]\d\d:\d\d$/.test(value.dateTime)
      ? value.dateTime
      : `${value.dateTime}Z`,
  ).toISOString();
}
export type ExportBooking = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
};
export async function exportBooking(
  provider: Provider,
  tokens: Tokens,
  booking: ExportBooking,
  eventId?: string,
) {
  if (provider === "google")
    return exportGoogleBooking(tokens, booking, eventId);
  if (provider === "outlook")
    return exportOutlookBooking(tokens, booking, eventId);
  throw Error("SYNC_FAILED");
}
