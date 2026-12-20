import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarBusy } from "@/modules/business-tools/calendars";
import { googleCalendars } from "@/modules/business-tools/google-calendar";
import { outlookCalendars } from "@/modules/business-tools/outlook-calendar";
import { validateSelection } from "@/modules/business-tools/calendar-selection";
const start = "2027-01-01T00:00:00Z";
const end = "2027-01-02T00:00:00Z";
const config = {
  accountId: "fixture",
  calendarId: "work",
  write: true,
  availabilityIds: ["personal/id", "extra"],
};
const token = { accessToken: "fixture", expiresAt: 1 };
const event = {
  id: "same",
  start: { dateTime: start, timeZone: "UTC" },
  end: { dateTime: end, timeZone: "UTC" },
};
afterEach(() => vi.unstubAllGlobals());
describe.each(["google", "outlook"] as const)("%s availability", (provider) => {
  const tokens = { ...token, [provider]: config };
  const field = provider === "google" ? "items" : "value";
  it("checks each calendar without excluding unrelated events matching an export ID", async () => {
    const request = vi.fn(async () =>
      Response.json({ [field]: [event, { ...event, id: "mapped" }] }),
    );
    vi.stubGlobal("fetch", request);
    const busy = await calendarBusy(
      provider,
      tokens,
      start,
      end,
      new Set(["mapped"]),
    );
    expect(busy).toHaveLength(5);
    expect(new Set(busy.map((b) => b.key)).size).toBe(5);
    expect(JSON.stringify(busy)).not.toContain("personal");
    expect(request).toHaveBeenCalledTimes(3);
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining("/personal%2Fid/"),
      expect.anything(),
    );
    expect(config.calendarId).toBe("work");
  });
  it("rejects the whole snapshot on one unavailable source", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("personal")
          ? new Response(null, { status: 403 })
          : Response.json({ [field]: [event] }),
      ),
    );
    await expect(
      calendarBusy(provider, tokens, start, end, new Set()),
    ).rejects.toThrow();
  });
  it("keeps a readable secondary calendar out of the writable target choices", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          [field]: [
            {
              id: "read",
              name: "Personal",
              summary: "Personal",
              accessRole: "reader",
              timeZone: "UTC",
              canEdit: false,
            },
            {
              id: "write",
              name: "Work",
              summary: "Work",
              accessRole: "writer",
              timeZone: "UTC",
              canEdit: true,
            },
          ],
        }),
      ),
    );
    const choices = await (provider === "google"
      ? googleCalendars(tokens, true)
      : outlookCalendars(tokens, true));
    expect(choices).toHaveLength(2);
    expect(() => validateSelection(choices, "read", [])).toThrow();
    expect(validateSelection(choices, "write", ["read"]).id).toBe("write");
  });
});
