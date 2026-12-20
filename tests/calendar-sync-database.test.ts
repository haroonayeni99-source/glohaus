import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { enrolAccount, type SqlClient } from "@/modules/accounts/repository";
import { updateProfile, saveService } from "@/modules/professionals/repository";
import { saveSchedule } from "@/modules/availability/repository";
const identity = vi.hoisted(() => ({ run: vi.fn(), worker: vi.fn() }));
vi.mock("@/lib/db", () => ({ withIdentity: identity.run }));
vi.mock("@/modules/payments/worker", () => ({
  withPaymentWorker: identity.worker,
}));
vi.mock("@/modules/business-tools/ics", async (original) => ({
  ...(await original<typeof import("@/modules/business-tools/ics")>()),
  fetchFeed: vi.fn(),
}));
import { fetchFeed } from "@/modules/business-tools/ics";
import {
  storeConnection,
  syncProfessional,
} from "@/modules/business-tools/repository";
import { unseal } from "@/modules/business-tools/secrets";
import {
  refreshServiceCalendars,
  runBusinessToolsWorker,
} from "@/modules/business-tools/worker";
const db = await createTestDatabase();
let pro: string, service: string;
const authId = "calendar-sync-fixture";
const start = new Date(Date.now() + 7 * 86400000);
start.setUTCHours(12, 0, 0, 0);
const startsAt = start.toISOString(),
  endsAt = new Date(start.getTime() + 3600000).toISOString();
const calendarTime = (iso: string) =>
  iso.replaceAll(/[-:]/g, "").replace(/\.\d{3}/, "");
const feed = (from = startsAt, to = endsAt, status = "") =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:fixture-private-id\r\nDTSTART:${calendarTime(from)}\r\nDTEND:${calendarTime(to)}\r\nSUMMARY:Private appointment name\r\n${status ? `STATUS:${status}\r\n` : ""}END:VEVENT\r\nEND:VCALENDAR`;
async function as<T>(caller: string, work: (sql: SqlClient) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true)", [caller]);
    return work(tx);
  });
}
async function connect(label = "Subscribed calendar") {
  return as(authId, (sql) =>
    storeConnection(sql, pro, "ics", label, {
      accessToken: "",
      expiresAt: 0,
      feedUrl: "https://calendar.example.test/private-feed.ics",
    }),
  );
}
async function reserve(at = startsAt) {
  return as(
    "calendar-sync-customer",
    async (sql) =>
      (
        await sql.query<{ data: { id: string } }>(
          "SELECT beauty.reserve_booking($1,$2,beauty.public_service_policy($1)->>'token',true) AS data",
          [service, at],
        )
      ).rows[0].data.id,
  );
}
beforeAll(async () => {
  await applyTestMigrations(db);
  identity.run.mockImplementation(as);
  identity.worker.mockImplementation(
    (work: (sql: SqlClient) => Promise<unknown>) =>
      db.transaction(async (tx) => {
        await tx.exec("SET LOCAL ROLE beauty_payment_worker");
        return work(tx);
      }),
  );
  for (const caller of [authId, "calendar-sync-customer"])
    await as(caller, async (sql) => {
      const account = await enrolAccount(
        sql,
        {
          authId: caller,
          email: `${caller}@example.test`,
          displayName: caller,
          secondFactorAge: null,
        },
        caller === authId ? "professional" : "customer",
      );
      if (caller === authId) pro = account.professionalId!;
    });
  await as(authId, async (sql) => {
    await updateProfile(sql, pro, {
      slug: "calendar-sync-fixture",
      businessName: "Calendar sync fixture",
      bio: "Fictional professional for calendar synchronisation tests.",
      city: "London",
      category: "Nails",
      publicationStatus: "published",
    });
    service = (
      await saveService(sql, pro, {
        name: "Manicure",
        description: "",
        durationMinutes: 60,
        pricePence: 4500,
        depositPence: 1500,
        active: true,
      })
    ).id as string;
    await saveSchedule(
      sql,
      pro,
      Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        startMinute: 480,
        endMinute: 1200,
      })),
    );
    await sql.query(
      "INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id) VALUES($1,'acct_calendar_sync_fixture')",
      [pro],
    );
  });
  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_payment_worker");
    await tx.query(
      "SELECT beauty.sync_connect_account('acct_calendar_sync_fixture',true)",
    );
    await tx.query(
      "SELECT beauty.sync_connect_verification('acct_calendar_sync_fixture',true)",
    );
  });
});
beforeEach(() => {
  vi.stubEnv("BUSINESS_TOOLS_ENCRYPTION_KEY", "ab".repeat(32));
  vi.mocked(fetchFeed).mockResolvedValue(feed());
});
afterEach(async () => {
  await db.query(
    "DELETE FROM beauty.business_connections WHERE professional_id=$1",
    [pro],
  );
  await db.query(
    "DELETE FROM beauty.availability_blocks WHERE professional_id=$1",
    [pro],
  );
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});
afterAll(() => db.close());
describe("real calendar sync transactions with a simulated external feed", () => {
  it.each(["google", "outlook"] as const)("does not contact disabled %s providers or erase existing busy times", async provider => {
    const c = await as(authId, sql => storeConnection(sql, pro, provider, "Disabled calendar", { accessToken: "fixture-only", expiresAt: Date.now() + 3600000 }));
    await as(authId, sql => sql.query("INSERT INTO beauty.external_calendar_busy(connection_id,professional_id,event_key,starts_at,ends_at) VALUES($1,$2,'existing',$3,$4)", [c.id, pro, startsAt, endsAt]));
    expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 0, failed: 0 });
    const result = await db.query("SELECT event_key FROM beauty.external_calendar_busy WHERE connection_id=$1", [c.id]);
    expect(result.rows).toEqual([{ event_key: "existing" }]);
    const state = await db.query("SELECT lease_until,successes FROM beauty.business_connections WHERE id=$1", [c.id]);
    expect(state.rows[0]).toEqual({ lease_until: null, successes: 0 });
  });

  it("imports busy times atomically, stores encrypted credentials and blocks an overlapping booking", async () => {
    const c = await connect();
    expect(await syncProfessional(authId, pro, c.id)).toEqual({
      synced: 1,
      failed: 0,
    });
    const status = await db.query<{
      status: string;
      successes: number;
      secret_ciphertext: string;
    }>(
      "SELECT status,successes,secret_ciphertext FROM beauty.business_connections WHERE id=$1",
      [c.id],
    );
    expect(status.rows[0]).toMatchObject({ status: "connected", successes: 1 });
    expect(status.rows[0].secret_ciphertext).not.toContain("private-feed");
    expect(
      unseal(status.rows[0].secret_ciphertext, `${pro}:ics`),
    ).toMatchObject({
      feedUrl: "https://calendar.example.test/private-feed.ics",
    });
    const busy = await db.query(
      "SELECT event_key,starts_at,ends_at FROM beauty.external_calendar_busy WHERE connection_id=$1",
      [c.id],
    );
    expect(busy.rows).toHaveLength(1);
    expect(JSON.stringify(busy.rows)).not.toContain("Private appointment");
    await expect(reserve()).rejects.toThrow("SLOT_TAKEN");
  });
  it("deduplicates repeated imports and replaces rescheduled external events", async () => {
    const c = await connect();
    await syncProfessional(authId, pro, c.id);
    await syncProfessional(authId, pro, c.id);
    expect(
      (
        await db.query(
          "SELECT * FROM beauty.external_calendar_busy WHERE connection_id=$1",
          [c.id],
        )
      ).rows,
    ).toHaveLength(1);
    const moved = new Date(start.getTime() + 2 * 3600000).toISOString();
    vi.mocked(fetchFeed).mockResolvedValue(
      feed(moved, new Date(start.getTime() + 3 * 3600000).toISOString()),
    );
    await syncProfessional(authId, pro, c.id);
    const row = (
      await db.query<{ starts_at: Date }>(
        "SELECT starts_at FROM beauty.external_calendar_busy WHERE connection_id=$1",
        [c.id],
      )
    ).rows[0];
    expect(new Date(row.starts_at).toISOString()).toBe(moved);
  });
  it("removes cancelled appointments without changing manually blocked time", async () => {
    const c = await connect();
    await as(authId, (sql) =>
      sql.query(
        "INSERT INTO beauty.availability_blocks(professional_id,starts_at,ends_at,label) VALUES($1,$2,$3,'Private regular client')",
        [
          pro,
          new Date(start.getTime() + 4 * 3600000).toISOString(),
          new Date(start.getTime() + 5 * 3600000).toISOString(),
        ],
      ),
    );
    await syncProfessional(authId, pro, c.id);
    vi.mocked(fetchFeed).mockResolvedValue(feed(startsAt, endsAt, "CANCELLED"));
    await syncProfessional(authId, pro, c.id);
    expect(
      (
        await db.query(
          "SELECT * FROM beauty.external_calendar_busy WHERE connection_id=$1",
          [c.id],
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      (
        await db.query(
          "SELECT * FROM beauty.availability_blocks WHERE professional_id=$1",
          [pro],
        )
      ).rows,
    ).toHaveLength(1);
  });
  it("keeps the last busy snapshot on an outage and pauses new bookings", async () => {
    const c = await connect();
    await syncProfessional(authId, pro, c.id);
    vi.mocked(fetchFeed).mockRejectedValue(Error("SYNC_FAILED"));
    expect(await syncProfessional(authId, pro, c.id)).toEqual({
      synced: 0,
      failed: 1,
    });
    const row = (
      await db.query(
        "SELECT status,last_error,failures FROM beauty.business_connections WHERE id=$1",
        [c.id],
      )
    ).rows[0];
    expect(row).toMatchObject({
      status: "error",
      last_error: "SYNC_FAILED",
      failures: 1,
    });
    expect(
      (
        await db.query(
          "SELECT * FROM beauty.external_calendar_busy WHERE connection_id=$1",
          [c.id],
        )
      ).rows,
    ).toHaveLength(1);
    await expect(reserve()).rejects.toThrow("CALENDAR_UNAVAILABLE");
  });
  it("cannot sync another professional's connection", async () => {
    const c = await connect();
    expect(await syncProfessional("calendar-sync-customer", pro, c.id)).toEqual(
      { synced: 0, failed: 0 },
    );
    expect(fetchFeed).not.toHaveBeenCalled();
  });
  it("does not restore a connection disconnected during an in-flight download", async () => {
    const c = await connect();
    let release!: (value: string) => void;
    let started!: () => void;
    const downloading = new Promise<void>((resolve) => {
      started = resolve;
    });
    vi.mocked(fetchFeed).mockImplementationOnce(() => {
      started();
      return new Promise<string>((resolve) => {
        release = resolve;
      });
    });
    const syncing = syncProfessional(authId, pro, c.id);
    await downloading;
    await as(authId, (sql) =>
      sql.query(
        "UPDATE beauty.business_connections SET status='disconnected',secret_ciphertext='' WHERE id=$1",
        [c.id],
      ),
    );
    release(feed());
    expect(await syncing).toEqual({ synced: 0, failed: 0 });
    expect(
      (
        await db.query(
          "SELECT status,secret_ciphertext FROM beauty.business_connections WHERE id=$1",
          [c.id],
        )
      ).rows[0],
    ).toEqual({ status: "disconnected", secret_ciphertext: "" });
    expect(
      (
        await db.query(
          "SELECT * FROM beauty.external_calendar_busy WHERE connection_id=$1",
          [c.id],
        )
      ).rows,
    ).toHaveLength(0);
  });
  it("enforces the connection cap while permitting reconnection of an existing calendar", async () => {
    const initial = await connect("Calendar 0");
    for (let i = 1; i < 8; i++) await connect(`Calendar ${i}`);
    await expect(connect("Calendar 8")).rejects.toThrow("TOO_MANY_CONNECTIONS");
    expect((await connect("Calendar 0")).id).toBe(initial.id);
  });
  it.skipIf(process.env.GLOHAUS_PUBLIC_FEED_SMOKE !== "1")(
    "fetches the official public GOV.UK calendar over real HTTPS and commits its busy snapshot",
    async () => {
      const actual = await vi.importActual<
        typeof import("@/modules/business-tools/ics")
      >("@/modules/business-tools/ics");
      let transportError: unknown;
      vi.mocked(fetchFeed).mockImplementationOnce(async (url) => {
        try {
          return await actual.fetchFeed(url);
        } catch (error) {
          transportError = error;
          throw error;
        }
      });
      const c = await as(authId, (sql) =>
        storeConnection(sql, pro, "ics", "GOV.UK public feed smoke test", {
          accessToken: "",
          expiresAt: 0,
          feedUrl: "https://www.gov.uk/bank-holidays/england-and-wales.ics",
        }),
      );
      const result = await syncProfessional(authId, pro, c.id);
      expect(transportError).toBeUndefined();
      expect(result).toEqual({ synced: 1, failed: 0 });
      const row = (
        await db.query(
          "SELECT status,successes,last_error FROM beauty.business_connections WHERE id=$1",
          [c.id],
        )
      ).rows[0];
      expect(row).toMatchObject({
        status: "connected",
        successes: 1,
        last_error: null,
      });
      expect(fetchFeed).toHaveBeenCalledWith(
        "https://www.gov.uk/bank-holidays/england-and-wales.ics",
      );
    },
  );

  it("refreshes every one of eight calendars before allowing a booking preflight", async () => {
    for (let i = 0; i < 8; i++) await connect(`Preflight ${i}`);
    await expect(
      refreshServiceCalendars(service, true),
    ).resolves.toBeUndefined();
    expect(fetchFeed).toHaveBeenCalledTimes(8);
    const rows = await db.query<{ status: string }>(
      "SELECT status FROM beauty.business_connections WHERE professional_id=$1",
      [pro],
    );
    expect(rows.rows).toHaveLength(8);
    expect(rows.rows.every((row) => row.status === "connected")).toBe(true);
  });
  it("recovers a queued connection through the real worker routing function", async () => {
    const c = await connect();
    expect(await runBusinessToolsWorker()).toEqual({
      configured: true,
      synced: 1,
      failed: 0,
    });
    expect(
      (
        await db.query<{ status: string }>(
          "SELECT status FROM beauty.business_connections WHERE id=$1",
          [c.id],
        )
      ).rows[0].status,
    ).toBe("connected");
  });
});

describe("Google selection and reconnect isolation with the real database", () => {
  const google = { accountId: "owner@example.test", calendarId: "chosen@example.test", calendarName: "Work", timeZone: "Europe/London", write: false };
  beforeEach(() => {
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "fixture-only");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "fixture-only");
    vi.stubEnv("GOOGLE_CALENDAR_ENABLED", "false");
    vi.stubEnv("GOOGLE_CALENDAR_TEST_PROFESSIONAL_IDS", pro);
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => {
      if (String(url).endsWith("/watch")) return Response.json({ id: "watch", resourceId: "resource", expiration: String(Date.now() + 86400000) });
      return Response.json({ timeZone: "Europe/London", items: [{ id: "external-private-event", start: { dateTime: startsAt }, end: { dateTime: endsAt } }] });
    }));
  });
  afterEach(() => vi.unstubAllGlobals());
  it("requires explicit selection before any provider request and pauses booking", async () => {
    const c = await as(authId, sql => storeConnection(sql, pro, "google", "Google pending", { accessToken: "fixture", expiresAt: Date.now()+3600000, google: { accountId: google.accountId, write: false } }));
    expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 0, failed: 0 });
    expect(fetch).not.toHaveBeenCalled();
    expect((await db.query("SELECT status,last_error,lease_until FROM beauty.business_connections WHERE id=$1", [c.id])).rows[0]).toEqual({ status: "pending", last_error: null, lease_until: null });
    await expect(reserve()).rejects.toThrow("CALENDAR_UNAVAILABLE");
  });
  it("imports selected calendar busy times without private details, blocks conflicts and isolates another identity", async () => {
    const c = await as(authId, sql => storeConnection(sql, pro, "google", "Google work", { accessToken: "fixture", expiresAt: Date.now()+3600000, google }));
    expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 1, failed: 0 });
    const rows = (await db.query<{ event_key: string }>("SELECT event_key,starts_at,ends_at FROM beauty.external_calendar_busy WHERE connection_id=$1", [c.id])).rows;
    expect(rows).toHaveLength(1); expect(rows[0].event_key).toBe("external-private-event");
    await expect(reserve()).rejects.toThrow("SLOT_TAKEN");
    expect(await syncProfessional("calendar-sync-customer", pro, c.id)).toEqual({ synced: 0, failed: 0 });
    expect(vi.mocked(fetch).mock.calls.every(c => String((c as unknown as [string])[0]).includes("chosen%40example.test"))).toBe(true);
  });
  it("retains the complete stored snapshot if a second Google calendar becomes unavailable", async () => {
    const c = await as(authId, sql => storeConnection(sql, pro, "google", "Google work", {
      accessToken: "fixture", expiresAt: Date.now()+3600000, google: { ...google, availabilityIds: ["second"] }
    }));
    expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 1, failed: 0 });
    const snapshot = async () => (await db.query("SELECT event_key,starts_at,ends_at FROM beauty.external_calendar_busy WHERE connection_id=$1 ORDER BY event_key", [c.id])).rows;
    const initial = await snapshot();
    expect(initial).toHaveLength(2);
    await expect(reserve()).rejects.toThrow("SLOT_TAKEN");
    vi.stubGlobal("fetch", vi.fn(async (url:string) => url.includes("/second/") ? new Response(null, {status:403}) : Response.json({items:[]})));
    expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 0, failed: 1 });
    expect(await snapshot()).toEqual(initial);
    await expect(reserve()).rejects.toThrow("CALENDAR_UNAVAILABLE");
  });
  it("erases credentials on disconnect and restores the same selected target on reconnect", async () => {
    const { disconnectConnection } = await import("@/modules/business-tools/disconnect");
    const c = await as(authId, sql => storeConnection(sql, pro, "google", "Google work", { accessToken: "fixture-secret-access", refreshToken: "fixture-secret-refresh", expiresAt: Date.now()+3600000, google }));
    await as(authId, sql => disconnectConnection(sql, pro, c.id));
    const row = (await db.query<{ secret_ciphertext: string; status: string }>("SELECT secret_ciphertext,status FROM beauty.business_connections WHERE id=$1", [c.id])).rows[0];
    const saved = unseal(row.secret_ciphertext, `${pro}:google`);
    expect(saved).toEqual({ accessToken: "", expiresAt: 0, google });
    expect(row.status).toBe("disconnected");
    const reconnect = await as(authId, sql => storeConnection(sql, pro, "google", "Google work", { accessToken: "replacement", expiresAt: Date.now()+3600000, google: { accountId: google.accountId, write: false } }));
    expect(reconnect.id).toBe(c.id);
    expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 1, failed: 0 });
  });
  it("exports, reschedules and cancels the same booking without duplicate entries across retries", async () => {
    const remote = new Map<string, Record<string, unknown>>();
    let posts = 0;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
      if (String(url).endsWith("/watch")) return Response.json({ id: "watch", resourceId: "resource", expiration: String(Date.now()+86400000) });
      const parsed = new URL(String(url));
      const eventId = decodeURIComponent(parsed.pathname.split("/").at(-1)!);
      if (init.method === "POST") {
        posts++;
        const body = JSON.parse(String(init.body));
        if (remote.has(body.id)) return new Response(null, { status: 409 });
        remote.set(body.id, { ...body, etag: '"v1"' });
        return Response.json(remote.get(body.id));
      }
      if (init.method === "PATCH") {
        remote.set(eventId, { ...remote.get(eventId), ...JSON.parse(String(init.body)), etag: '"v2"' });
        return Response.json(remote.get(eventId));
      }
      if (init.method === "DELETE") { remote.delete(eventId); return new Response(null, { status: 204 }); }
      if (eventId === "events") return Response.json({ items: [...remote.values()], timeZone: "Europe/London" });
      return remote.has(eventId) ? Response.json(remote.get(eventId)) : new Response(null, { status: 404 });
    }));
    const c = await as(authId, sql => storeConnection(sql, pro, "google", "Google export", { accessToken: "fixture", expiresAt: Date.now()+3600000, google: { ...google, write: true } }, true));
    expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 1, failed: 0 });
    const at = new Date(start.getTime()+20*86400000).toISOString();
    const end = new Date(Date.parse(at)+3600000).toISOString();
    const booking = (await db.query<{ id: string }>(`INSERT INTO beauty.bookings(professional_id,customer_id,service_id,service_name,customer_name,professional_name,starts_at,ends_at,duration_minutes,price_pence,deposit_pence,status,hold_expires_at) VALUES($1,(SELECT id FROM beauty.users WHERE auth_id='calendar-sync-customer'),$2,'Fixture service','Private customer','Fixture studio',$3,$4,60,4500,1500,'payment_pending',now()+interval '10 minutes') RETURNING id`, [pro, service, at, end])).rows[0].id;
    {
      await db.query("UPDATE beauty.bookings SET status='confirmed' WHERE id=$1", [booking]);
      expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 1, failed: 0 });
      expect(remote.size).toBe(1); const eventId = [...remote.keys()][0];
      await syncProfessional(authId, pro, c.id); expect(posts).toBe(1);
      await db.query("UPDATE beauty.bookings SET starts_at=starts_at+interval '1 day',ends_at=ends_at+interval '1 day' WHERE id=$1", [booking]);
      expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 1, failed: 0 });
      expect([...remote.keys()]).toEqual([eventId]); expect(posts).toBe(1);
      expect(JSON.stringify(remote.get(eventId))).not.toContain("Private customer");
      await db.query("UPDATE beauty.bookings SET status='cancelled' WHERE id=$1", [booking]);
      expect(await syncProfessional(authId, pro, c.id)).toEqual({ synced: 1, failed: 0 });
      expect(remote.size).toBe(0);
      expect((await db.query("SELECT 1 FROM beauty.calendar_exports WHERE connection_id=$1", [c.id])).rows).toHaveLength(0);
    } // The disposable database, including notification/audit references, closes in afterAll.
  });
  it("rejects replacing an existing connection with a different Google identity", async () => {
    await as(authId, sql => storeConnection(sql, pro, "google", "Google work", { accessToken: "fixture", expiresAt: Date.now()+3600000, google }));
    await expect(as(authId, sql => storeConnection(sql, pro, "google", "Google work", { accessToken: "fixture2", expiresAt: Date.now()+3600000, google: { accountId: "other@example.test", write: false } }))).rejects.toThrow("RECONNECT_REQUIRED");
  });
});
