import { afterEach, describe, expect, it, vi } from "vitest";
import {
  exportGoogleBooking,
  googleCalendars,
  googleDateBoundary,
  googleEventsUrl,
} from "@/modules/business-tools/google-calendar";
const booking = {
  id: "11111111-1111-4111-8111-111111111111",
  starts_at: "2027-03-28T10:00:00Z",
  ends_at: "2027-03-28T11:00:00Z",
  status: "confirmed",
};
const id = `gh${booking.id.replaceAll("-", "")}`;
const token = {
  accessToken: "fixture-only",
  expiresAt: 1,
  google: {
    accountId: "owner@example.test",
    calendarId: "selected@group.calendar.google.com",
    write: true,
  },
};
const owned = {
  id,
  etag: '"version1"',
  extendedProperties: {
    private: { glohausBooking: booking.id, glohausSource: "glohaus.shop" },
  },
};
afterEach(() => vi.unstubAllGlobals());
describe("Google exports protect unrelated events", () => {
  it("targets the selected calendar and creates a private event without customer details", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ id }));
    vi.stubGlobal("fetch", fetcher);
    expect(await exportGoogleBooking(token, booking)).toBe(id);
    const [url, request] = fetcher.mock.calls[0];
    expect(url).toBe(googleEventsUrl(token));
    const body = JSON.parse(request.body);
    expect(body).toMatchObject({
      id,
      visibility: "private",
      extendedProperties: owned.extendedProperties,
    });
    expect(body).not.toHaveProperty("attendees");
    expect(body).not.toHaveProperty("description");
  });
  it("recovers an ambiguous insert using stable ID, verifies ownership and conditionally updates", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(Response.json(owned))
      .mockResolvedValueOnce(Response.json({ id }));
    vi.stubGlobal("fetch", fetcher);
    expect(await exportGoogleBooking(token, booking)).toBe(id);
    expect(fetcher.mock.calls.map((c) => c[1].method || "GET")).toEqual([
      "POST",
      "GET",
      "PATCH",
    ]);
    expect(fetcher.mock.calls[2][1].headers["If-Match"]).toBe('"version1"');
  });
  it.each(["confirmed", "cancelled"])(
    "never changes an unrelated mapped event (%s)",
    async (status) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(
          Response.json({ id, etag: '"v"', summary: "Private external event" }),
        );
      vi.stubGlobal("fetch", fetcher);
      await expect(
        exportGoogleBooking(token, { ...booking, status }, id),
      ).rejects.toThrow("GOOGLE_EVENT_NOT_OWNED");
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );
  it("never overwrites a colliding external event after POST 409", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ id, etag: '"v"' }));
    vi.stubGlobal("fetch", fetcher);
    await expect(exportGoogleBooking(token, booking)).rejects.toThrow(
      "GOOGLE_EVENT_NOT_OWNED",
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("removes only an owned cancelled appointment using its current version", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(owned))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    expect(
      await exportGoogleBooking(token, { ...booking, status: "cancelled" }, id),
    ).toBeNull();
    expect(fetcher.mock.calls[1][1]).toMatchObject({
      method: "DELETE",
      headers: { "If-Match": '"version1"' },
    });
  });
  it("does not create another entry if a mapped Google event has been manually removed", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 410 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(exportGoogleBooking(token, booking, id)).rejects.toThrow(
      "GOOGLE_EVENT_REMOVED",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("retries safely after a concurrent remote edit", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(owned))
      .mockResolvedValueOnce(new Response(null, { status: 412 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(exportGoogleBooking(token, booking, id)).rejects.toThrow(
      "SYNC_FAILED",
    );
  });
});
describe("Google all-day events and calendar selection", () => {
  it.each([
    ["2027-03-28", "Europe/London", "2027-03-28T00:00:00.000Z"],
    ["2027-03-29", "Europe/London", "2027-03-28T23:00:00.000Z"],
    ["2027-10-31", "Europe/London", "2027-10-30T23:00:00.000Z"],
    ["2027-11-01", "Europe/London", "2027-11-01T00:00:00.000Z"],
    ["2027-06-01", "America/New_York", "2027-06-01T04:00:00.000Z"],
    ["2027-06-01", "Asia/Kolkata", "2027-05-31T18:30:00.000Z"],
    ["2027-06-01", "Australia/Adelaide", "2027-05-31T14:30:00.000Z"],
  ])("converts %s midnight in %s", (date, zone, expected) =>
    expect(googleDateBoundary(date, zone)).toBe(expected),
  );
  it("rejects invalid dates and unsupported zones", () => {
    expect(() => googleDateBoundary("bad", "UTC")).toThrow();
    expect(() => googleDateBoundary("2027-06-01", "Unknown/Zone")).toThrow();
  });
  it("lists eligible calendars with bounded pagination and no event information", async () => {
    const choice = {
      id: "chosen",
      summary: "Work",
      timeZone: "Europe/London",
      accessRole: "writer",
    };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ items: [choice], nextPageToken: "next" }),
      )
      .mockResolvedValueOnce(Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetcher);
    expect(await googleCalendars(token)).toEqual([
      { ...choice, primary: false },
    ]);
    expect(String(fetcher.mock.calls[0][0])).toContain("minAccessRole=writer");
    expect(String(fetcher.mock.calls[1][0])).toContain("pageToken=next");
  });
});

describe("Google consent and token refresh", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("requires every requested permission and an offline refresh token", async () => {
    const { exchangeCode } = await import("@/modules/business-tools/oauth");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "fixture");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "fixture");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({
            access_token: "fixture",
            refresh_token: "fixture",
            scope: "https://www.googleapis.com/auth/calendar.events.readonly",
            expires_in: 3600,
          }),
        ),
    );
    await expect(
      exchangeCode(
        {
          provider: "google",
          authId: "owner",
          professionalId: "pro",
          verifier: "fixture",
          nonce: "fixture",
          expiresAt: Date.now() + 10000,
          writeCalendar: false,
        },
        "fixture-code",
      ),
    ).rejects.toThrow("RECONNECT_REQUIRED");
  });
  it("binds the connection to the Google primary calendar identity and waits for calendar selection", async () => {
    const { exchangeCode } = await import("@/modules/business-tools/oauth");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "fixture");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "fixture");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            access_token: "fixture",
            refresh_token: "fixture-refresh",
            scope:
              "https://www.googleapis.com/auth/calendar.events.readonly https://www.googleapis.com/auth/calendar.calendarlist.readonly",
            expires_in: 3600,
          }),
        )
        .mockResolvedValueOnce(Response.json({ id: "owner@example.test" })),
    );
    const tokens = await exchangeCode(
      {
        provider: "google",
        authId: "owner",
        professionalId: "pro",
        verifier: "fixture",
        nonce: "fixture",
        expiresAt: Date.now() + 10000,
        writeCalendar: false,
      },
      "fixture-code",
    );
    expect(tokens.google).toEqual({
      accountId: "owner@example.test",
      write: false,
    });
  });
  it("preserves the selected target and refresh token when Google does not rotate it", async () => {
    const { freshTokens } = await import("@/modules/business-tools/oauth");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "fixture");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "fixture");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ access_token: "new", expires_in: 3600 }),
        ),
    );
    const result = await freshTokens(
      "google",
      { ...token, expiresAt: 0, refreshToken: "keep" },
      "pro",
    );
    expect(result.accessToken).toBe("new");
    expect(result.refreshToken).toBe("keep");
    expect(result.google).toEqual(token.google);
  });
});
