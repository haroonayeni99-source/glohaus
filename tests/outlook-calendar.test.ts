import { afterEach, expect, it, vi } from "vitest";
import { exportBooking } from "@/modules/business-tools/calendars";
import {
  exportOutlookBooking,
  outlookBookingProperty,
} from "@/modules/business-tools/outlook-calendar";
const booking = {
  id: "11111111-1111-4111-8111-111111111111",
  starts_at: "2027-03-28T10:00:00Z",
  ends_at: "2027-03-28T11:00:00Z",
  status: "confirmed",
};
const tokens = { accessToken: "fixture-only", expiresAt: 1 };
const owned = {
  id: "owned-event",
  "@odata.etag": 'W/"version1"',
  singleValueExtendedProperties: [
    { id: outlookBookingProperty, value: `glohaus.shop:${booking.id}` },
  ],
};
afterEach(() => vi.unstubAllGlobals());
it.each(["confirmed", "cancelled"])(
  "refuses to change an unmarked %s mapped event",
  async (status) => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: owned.id, "@odata.etag": owned["@odata.etag"] }),
      );
    vi.stubGlobal("fetch", fetcher);
    await expect(
      exportOutlookBooking(tokens, { ...booking, status }, owned.id),
    ).rejects.toThrow("OUTLOOK_EVENT_NOT_OWNED");
    expect(fetcher).toHaveBeenCalledTimes(1);
  },
);
it.each(["confirmed", "cancelled"])(
  "conditionally changes only its owned %s event",
  async (status) => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(owned))
      .mockResolvedValueOnce(
        status === "cancelled"
          ? new Response(null, { status: 204 })
          : Response.json({ id: owned.id }),
      );
    vi.stubGlobal("fetch", fetcher);
    expect(
      await exportOutlookBooking(tokens, { ...booking, status }, owned.id),
    ).toBe(status === "cancelled" ? null : owned.id);
    expect(fetcher.mock.calls[1][1]).toMatchObject({
      method: status === "cancelled" ? "DELETE" : "PATCH",
      headers: { "If-Match": owned["@odata.etag"] },
    });
  },
);
it("recovers an insert with a lost mapping instead of creating a duplicate", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ value: [owned] }))
    .mockResolvedValueOnce(Response.json({ id: owned.id }));
  vi.stubGlobal("fetch", fetcher);
  expect(await exportOutlookBooking(tokens, booking)).toBe(owned.id);
  expect(fetcher.mock.calls.map((c) => c[1].method || "GET")).toEqual([
    "GET",
    "PATCH",
  ]);
});
it("creates private, idempotent events without customer details", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ value: [] }))
    .mockResolvedValueOnce(Response.json({ id: owned.id }));
  vi.stubGlobal("fetch", fetcher);
  await exportOutlookBooking(tokens, booking);
  const body = JSON.parse(fetcher.mock.calls[1][1].body);
  expect(body).toMatchObject({
    transactionId: booking.id,
    sensitivity: "private",
    singleValueExtendedProperties: owned.singleValueExtendedProperties,
  });
  expect(body).not.toHaveProperty("attendees");
  expect(body).not.toHaveProperty("body");
});
it.each([
  { value: [owned, owned] },
  { value: [owned], "@odata.nextLink": "https://graph.microsoft.com/next" },
])("fails closed on ambiguous recovery", async (data) => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(data));
  vi.stubGlobal("fetch", fetcher);
  await expect(exportOutlookBooking(tokens, booking)).rejects.toThrow(
    "SYNC_FAILED",
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("does not recreate a mapped event removed outside GLOHAUS", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(exportOutlookBooking(tokens, booking, owned.id)).rejects.toThrow(
    "OUTLOOK_EVENT_REMOVED",
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("preserves a concurrent-edit rejection for retry rather than overwriting", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json(owned))
    .mockResolvedValueOnce(new Response(null, { status: 412 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(exportOutlookBooking(tokens, booking, owned.id)).rejects.toThrow(
    "SYNC_FAILED",
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("rejects read-only providers without a Microsoft request", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(exportBooking("ics", tokens, booking)).rejects.toThrow(
    "SYNC_FAILED",
  );
  expect(fetcher).not.toHaveBeenCalled();
});

it("scopes export lookup and insert to the selected calendar", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ value: [] }))
    .mockResolvedValueOnce(Response.json({ id: "new-event" }));
  vi.stubGlobal("fetch", fetcher);
  await exportOutlookBooking(
    {
      ...tokens,
      outlook: { accountId: "owner", calendarId: "work/id", write: true },
    },
    booking,
  );
  expect(fetcher.mock.calls[0][0]).toContain("/me/calendars/work%2Fid/events?");
  expect(fetcher.mock.calls[1][0]).toBe(
    "https://graph.microsoft.com/v1.0/me/calendars/work%2Fid/events",
  );
});

it("rejects calendar pagination outside the Graph calendar collection", async () => {
  const { outlookCalendars } = await import("@/modules/business-tools/outlook-calendar");
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ value: [], "@odata.nextLink": "https://outside.example.test/calendars" }));
  vi.stubGlobal("fetch", fetcher);
  await expect(outlookCalendars(tokens)).rejects.toThrow("SYNC_FAILED");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("offers only writable targets when booking export is enabled", async () => {
  const { outlookCalendars } = await import("@/modules/business-tools/outlook-calendar");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ value: [{id: "read", name: "Read only", canEdit: false}, {id: "write", name: "Work", canEdit: true}] })));
  const choices = await outlookCalendars({...tokens, outlook: {accountId: "owner", write: true}});
  expect(choices.map(c => c.id)).toEqual(["write"]);
});
