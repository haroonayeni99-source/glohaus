import "server-only";
import { providerJson, type Tokens } from "./oauth";
import { createHash } from "node:crypto";
import type { ExportBooking } from "./calendars";

// A private application property, never a customer name or treatment description.
export const outlookBookingProperty =
  "String {d5aa6798-20e4-4571-9bdf-c2ecae49189b} Name GlohausBooking";
export function outlookEventsUrl(tokens: Tokens) {
  return tokens.outlook?.calendarId
    ? `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(tokens.outlook.calendarId)}/events`
    : "https://graph.microsoft.com/v1.0/me/events";
}
export function outlookAccountLabel(id: string) {
  return `Outlook Calendar · ${createHash("sha256").update(id).digest("hex").slice(0, 24)}`;
}
export async function outlookCalendars(
  tokens: Tokens,
  includeAvailability = false,
) {
  const choices: {
    id: string;
    summary: string;
    timeZone: string;
    availabilityOnly?: boolean;
  }[] = [];
  let next =
    "https://graph.microsoft.com/v1.0/me/calendars?$select=id,name,canEdit&$top=100";
  for (let page = 0; page < 10; page++) {
    const url = new URL(next);
    if (
      url.origin !== "https://graph.microsoft.com" ||
      url.pathname !== "/v1.0/me/calendars"
    )
      throw Error("SYNC_FAILED");
    const data = await providerJson(url.toString(), {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    if (!Array.isArray(data.value)) throw Error("SYNC_FAILED");
    for (const item of data.value) {
      if (
        typeof item.id !== "string" ||
        !item.id ||
        typeof item.name !== "string"
      )
        throw Error("SYNC_FAILED");
      const availabilityOnly = tokens.outlook?.write && item.canEdit !== true;
      if (!availabilityOnly || includeAvailability)
        choices.push({
          id: item.id,
          summary: item.name,
          timeZone: "UTC",
          ...(availabilityOnly ? { availabilityOnly: true } : {}),
        });
    }
    next = data["@odata.nextLink"] || "";
    if (!next) return choices;
  }
  throw Error("SYNC_FAILED");
}
export async function exportOutlookBooking(
  tokens: Tokens,
  booking: ExportBooking,
  eventId?: string,
) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(booking.id))
    throw Error("SYNC_FAILED");
  const headers = {
    Authorization: `Bearer ${tokens.accessToken}`,
    "Content-Type": "application/json",
  };
  const base = outlookEventsUrl(tokens);
  const value = `glohaus.shop:${booking.id}`;
  const send = (url: string, init: RequestInit = {}) =>
    fetch(url, {
      ...init,
      headers: { ...headers, ...init.headers },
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
  const validate = (event: Record<string, unknown>) => {
    const properties = event.singleValueExtendedProperties;
    if (
      typeof event.id !== "string" ||
      !event.id ||
      typeof event["@odata.etag"] !== "string" ||
      !event["@odata.etag"] ||
      !Array.isArray(properties) ||
      !properties.some(
        (p) => p.id === outlookBookingProperty && p.value === value,
      )
    )
      throw Error("OUTLOOK_EVENT_NOT_OWNED");
    return event as { id: string; "@odata.etag": string };
  };
  const expand = `singleValueExtendedProperties($filter=id eq '${outlookBookingProperty}')`;
  let existing: { id: string; "@odata.etag": string } | null = null;
  if (eventId) {
    const response = await send(
      `${base}/${encodeURIComponent(eventId)}?${new URLSearchParams({ $expand: expand })}`,
    );
    if (![404, 410].includes(response.status)) {
      check(response);
      existing = validate(await response.json());
      if (existing.id !== eventId) throw Error("OUTLOOK_EVENT_NOT_OWNED");
    }
  } else {
    // Recover a successful insert whose response/mapping was lost before retrying.
    const query = new URLSearchParams({
      $filter: `singleValueExtendedProperties/Any(ep: ep/id eq '${outlookBookingProperty}' and ep/value eq '${value}')`,
      $expand: expand,
      $top: "2",
    });
    const response = await send(`${base}?${query}`);
    check(response);
    const data = await response.json();
    if (
      !Array.isArray(data.value) ||
      data.value.length > 1 ||
      data["@odata.nextLink"]
    )
      throw Error("SYNC_FAILED");
    if (data.value.length) existing = validate(data.value[0]);
  }
  const cancelled = !["confirmed", "completed"].includes(booking.status);
  if (cancelled) {
    if (existing) {
      const response = await send(
        `${base}/${encodeURIComponent(existing.id)}`,
        {
          method: "DELETE",
          headers: { "If-Match": existing["@odata.etag"] },
        },
      );
      if (![404, 410].includes(response.status)) check(response);
    }
    return null;
  }
  // Never recreate a mapped appointment deleted externally without explicit reconciliation.
  if (eventId && !existing) throw Error("OUTLOOK_EVENT_REMOVED");
  const body = {
    subject: "GLOHAUS appointment",
    sensitivity: "private",
    showAs: "busy",
    start: {
      dateTime: new Date(booking.starts_at).toISOString(),
      timeZone: "UTC",
    },
    end: { dateTime: new Date(booking.ends_at).toISOString(), timeZone: "UTC" },
    ...(!existing
      ? {
          transactionId: booking.id,
          singleValueExtendedProperties: [
            { id: outlookBookingProperty, value },
          ],
        }
      : {}),
  };
  const response = await send(
    existing ? `${base}/${encodeURIComponent(existing.id)}` : base,
    {
      method: existing ? "PATCH" : "POST",
      headers: existing ? { "If-Match": existing["@odata.etag"] } : {},
      body: JSON.stringify(body),
    },
  );
  check(response);
  const result = await response.json();
  if (
    typeof result.id !== "string" ||
    !result.id ||
    (existing && result.id !== existing.id)
  )
    throw Error("SYNC_FAILED");
  return result.id;
}
