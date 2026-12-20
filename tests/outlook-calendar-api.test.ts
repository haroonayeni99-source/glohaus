import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  account: vi.fn(),
  ready: vi.fn(),
  fresh: vi.fn(),
  calendars: vi.fn(),
  seal: vi.fn(),
  unseal: vi.fn(),
  sync: vi.fn(),
  query: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount: m.account }));
vi.mock("@/modules/business-tools/oauth", () => ({
  providerReady: m.ready,
  freshTokens: m.fresh,
}));
vi.mock("@/modules/business-tools/outlook-calendar", () => ({
  outlookCalendars: m.calendars,
}));
vi.mock("@/modules/business-tools/secrets", () => ({
  seal: m.seal,
  unseal: m.unseal,
}));
vi.mock("@/modules/business-tools/repository", () => ({
  syncProfessional: m.sync,
}));
import {
  GET,
  POST,
} from "@/app/api/v1/professional/connections/outlook/calendars/route";
import { AccessError } from "@/modules/accounts/domain";
const id = "11111111-1111-4111-8111-111111111111";
const target = {
  id: "work@example.test",
  summary: "Work",
  timeZone: "Europe/London",
  accessRole: "writer",
};
const token = {
  accessToken: "never-expose-access",
  refreshToken: "never-expose-refresh",
  expiresAt: Date.now() + 3600000,
  outlook: { accountId: "owner@example.test", write: true },
};
beforeEach(() => {
  m.ready.mockReturnValue(true);
  m.account.mockImplementation((_role, work) =>
    work(
      { query: m.query },
      { authId: "owner", professionalId: "professional" },
    ),
  );
  m.query.mockImplementation(async (sql: string) => ({
    rows: sql.startsWith("SELECT secret_ciphertext")
      ? [{ secret_ciphertext: "cipher", export_bookings: true }]
      : sql.startsWith("SELECT 1 FROM")
        ? []
        : [{ id }],
  }));
  m.unseal.mockReturnValue(token);
  m.fresh.mockResolvedValue(token);
  m.seal.mockReturnValue("rotated-cipher");
  m.calendars.mockResolvedValue([target]);
  m.sync.mockResolvedValue({ synced: 1, failed: 0 });
});
afterEach(() => vi.resetAllMocks());
function request(body: unknown, origin = "https://www.glohaus.shop") {
  return new Request(
    "https://www.glohaus.shop/api/v1/professional/connections/outlook/calendars",
    {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
it("rejects CSRF and malformed input before account access", async () => {
  expect(
    (
      await POST(
        request({ id, calendarId: target.id }, "https://attacker.example"),
      )
    ).status,
  ).toBe(403);
  expect(
    (await POST(request({ id: "bad", calendarId: target.id }))).status,
  ).toBe(400);
  expect(
    (
      await GET(
        new Request(
          "https://www.glohaus.shop/api/v1/professional/connections/outlook/calendars?id=bad",
        ),
      )
    ).status,
  ).toBe(400);
  expect(m.account).not.toHaveBeenCalled();
});
it("requires professional authentication and keeps disabled access closed", async () => {
  m.account.mockRejectedValueOnce(new AccessError("UNAUTHENTICATED", 401));
  expect((await POST(request({ id, calendarId: target.id }))).status).toBe(401);
  m.ready.mockReturnValue(false);
  expect((await POST(request({ id, calendarId: target.id }))).status).toBe(409);
  expect(m.fresh).not.toHaveBeenCalled();
});
it("returns only calendar choices, never credentials or account identity", async () => {
  const response = await GET(
    new Request(
      `https://www.glohaus.shop/api/v1/professional/connections/outlook/calendars?id=${id}`,
    ),
  );
  expect(await response.json()).toEqual({
    calendars: [target],
    selected: null,
  });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(m.query.mock.calls[0][1]).toEqual([id, "professional"]);
});
it("saves only a calendar actually returned for the authenticated owner, then synchronises", async () => {
  const response = await POST(request({ id, calendarId: target.id }));
  expect(await response.json()).toEqual({ saved: true, synced: 1, failed: 0 });
  expect(m.seal).toHaveBeenLastCalledWith(
    expect.objectContaining({
      outlook: expect.objectContaining({
        calendarId: target.id,
        calendarName: target.summary,
      }),
    }),
    "professional:outlook",
  );
  expect(m.sync).toHaveBeenCalledWith("owner", "professional", id);
});
it("rejects an arbitrary calendar ID", async () => {
  expect((await POST(request({ id, calendarId: "someone-else" }))).status).toBe(
    400,
  );
  expect(m.sync).not.toHaveBeenCalled();
});
it("never switches a selected calendar or applies existing mappings to an unselected target", async () => {
  m.unseal.mockReturnValueOnce({
    ...token,
    outlook: { ...token.outlook, calendarId: "old" },
  });
  m.fresh.mockResolvedValueOnce({
    ...token,
    outlook: { ...token.outlook, calendarId: "old" },
  });
  expect((await POST(request({ id, calendarId: target.id }))).status).toBe(409);
  m.query.mockImplementation(async (sql: string) => ({
    rows: sql.startsWith("SELECT secret_ciphertext")
      ? [{ secret_ciphertext: "cipher" }]
      : [{ id }],
  }));
  expect((await POST(request({ id, calendarId: target.id }))).status).toBe(409);
  expect(m.sync).not.toHaveBeenCalled();
});
it("cannot rotate or save credentials while a connection lease is active", async () => {
  m.query.mockResolvedValueOnce({ rows: [] });
  expect((await POST(request({ id, calendarId: target.id }))).status).toBe(404);
  expect(m.fresh).not.toHaveBeenCalled();
});

it("validates every availability source and seals the extra choices separately from the export target", async () => {
  const extra = { ...target, id: "personal", availabilityOnly: true };
  m.calendars.mockResolvedValue([target, extra]);
  for (const availabilityIds of [
    [target.id],
    ["unlisted"],
    ["personal", "personal"],
    ["1", "2", "3", "4", "5"],
  ]) {
    expect(
      (await POST(request({ id, calendarId: target.id, availabilityIds })))
        .status,
    ).toBe(400);
  }
  expect((await POST(request({ id, calendarId: extra.id }))).status).toBe(400);
  expect(m.sync).not.toHaveBeenCalled();
  expect(
    (
      await POST(
        request({ id, calendarId: target.id, availabilityIds: [extra.id] }),
      )
    ).status,
  ).toBe(200);
  expect(m.seal).toHaveBeenLastCalledWith(
    expect.objectContaining({
      outlook: expect.objectContaining({
        calendarId: target.id,
        availabilityIds: [extra.id],
      }),
    }),
    "professional:outlook",
  );
});
it("preserves saved extras on older clients and allows explicit removal only", async () => {
  const existing = {
    ...token,
    outlook: {
      ...token.outlook,
      calendarId: target.id,
      availabilityIds: ["personal"],
    },
  };
  m.unseal.mockReturnValue(existing);
  m.fresh.mockResolvedValue(existing);
  m.calendars.mockResolvedValue([target, { ...target, id: "personal" }]);
  for (const availabilityIds of [undefined, []]) {
    expect(
      (await POST(request({ id, calendarId: target.id, availabilityIds })))
        .status,
    ).toBe(200);
    expect(m.seal).toHaveBeenLastCalledWith(
      expect.objectContaining({
        outlook: expect.objectContaining({
          availabilityIds: availabilityIds ?? ["personal"],
        }),
      }),
      "professional:outlook",
    );
  }
});
