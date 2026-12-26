import { afterAll, beforeAll, expect, it } from "vitest";
import { Pool } from "pg";
import { academyAction } from "@/modules/academy/contract";
import { createTestDatabase, applyTestMigrations } from "./test-database";

const db = await createTestDatabase();
const days = (n: number) => new Date(Date.now() + n * 86400000).toISOString();
beforeAll(() => applyTestMigrations(db));
afterAll(() => db.close());
async function call(actor: string, data: unknown) {
  return db.transaction(async tx => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified','false',true)", [actor]);
    return (await tx.query<{ id: string }>("SELECT beauty.academy_manage($1,true,false) AS id", [JSON.stringify(academyAction.parse(data))])).rows[0].id;
  });
}
async function worker(sql: string, values: unknown[]) {
  return db.transaction(async tx => { await tx.exec("SET LOCAL ROLE beauty_payment_worker"); return tx.query(sql, values); });
}
async function fixture() {
  const trainer = crypto.randomUUID(), learner = crypto.randomUUID(), other = crypto.randomUUID(), course = crypto.randomUUID();
  for (const id of [trainer, learner, other]) await db.query("INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1::uuid,$1::text,$2,'Schedule fixture')", [id, id + "@example.test"]);
  await db.query("INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Trainer','Verified schedule fixture','verified',now()+interval '30 days','academy-draft-1')", [trainer]);
  await db.query("INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,deposit_pence,status) VALUES($1,$2,'Schedule fixture','Practical training fixture','Braiding','attendance',$3,$4,'London',5,10000,2000,'published')", [course, trainer, days(2), days(2.1)]);
  const booking = await call(learner, { action: "book", id: course, payment_option: "deposit", agreement: "academy-draft-1" });
  await worker("SELECT beauty.academy_record_payment($1,'initial',2000,$2,$3)", [booking, "cs_" + booking, "pi_" + booking]);
  const payload = { action: "reschedule", id: course, starts_at: days(4), ends_at: days(4.1), revision: 1, reason: "Venue availability changed" };
  return { trainer, learner, other, course, booking, payload };
}

it("moves the balance and earnings dates, preserves complaint holds, cancels stale reservations and notifies learners", async () => {
  const f = await fixture();
  const pending = await call(f.other, { action: "book", id: f.course, payment_option: "full", agreement: "academy-draft-1" });
  await call(f.learner, { action: "case", id: f.booking, kind: "dispute", reason: "Please review the proposed course arrangements" });
  await call(f.trainer, f.payload);
  const finance = (await db.query<{ due_at: Date; settlement: string; paid: number }>("SELECT due_at,settlement,paid FROM beauty.academy_finance WHERE booking_id=$1", [f.booking])).rows[0];
  expect(new Date(finance.due_at).getTime()).toBe(Date.parse(f.payload.starts_at) - 86400000);
  expect(finance).toMatchObject({ settlement: "review", paid: 2000 });
  expect((await db.query("SELECT status FROM beauty.academy_bookings WHERE id=$1", [pending])).rows[0]).toEqual({ status: "cancelled" });
  expect((await worker("SELECT beauty.academy_record_payment($1,'initial',10000,$2,$3) AS result", [pending, "cs_old_" + pending, "pi_old_" + pending])).rows[0]).toEqual({ result: "refund" });
  expect((await db.query("SELECT count(*)::int AS count FROM beauty.in_app_notifications WHERE user_id IN ($1,$2) AND title='Academy dates changed'", [f.learner, f.other])).rows[0]).toEqual({ count: 2 });
  const event = (await db.query<{ reason: string }>("SELECT reason FROM beauty.academy_audit WHERE target=$1 AND action='reschedule'", [f.course])).rows[0];
  expect(JSON.parse(event.reason)).toMatchObject({ reason: f.payload.reason, revision: 1 });
  await expect(call(f.trainer, f.payload)).rejects.toThrow("INVALID_TRANSITION");
});

it("denies cross-trainer edits, insufficient payment notice and invalidated verification without changing dates", async () => {
  const f = await fixture();
  await expect(call(f.other, f.payload)).rejects.toThrow("FORBIDDEN");
  await expect(call(f.trainer, { ...f.payload, starts_at: days(0.5), ends_at: days(0.6) })).rejects.toThrow("INVALID_TRANSITION");
  await expect(call(f.trainer, { ...f.payload, ends_at: days(3) })).rejects.toThrow("INVALID_TRANSITION");
  await db.query("UPDATE beauty.academy_trainers SET status='suspended' WHERE user_id=$1", [f.trainer]);
  await expect(call(f.trainer, f.payload)).rejects.toThrow("INVALID_TRANSITION");
  expect((await db.query("SELECT revision FROM beauty.academy_courses WHERE id=$1", [f.course])).rows[0]).toEqual({ revision: 1 });
});

it("rejects learner timetable conflicts and any approved transfer or prior check-in", async () => {
  const f = await fixture(), second = await fixture();
  await db.query("UPDATE beauty.academy_courses SET starts_at=$2,ends_at=$3 WHERE id=$1", [second.course, f.payload.starts_at, f.payload.ends_at]);
  await call(f.learner, { action: "book", id: second.course, payment_option: "full", agreement: "academy-draft-1" });
  await expect(call(f.trainer, f.payload)).rejects.toThrow("SCHEDULE_CONFLICT");
  await db.query("UPDATE beauty.academy_finance SET approved_at=now() WHERE booking_id=$1", [f.booking]);
  await expect(call(f.trainer, { ...f.payload, starts_at: days(6), ends_at: days(6.1) })).rejects.toThrow("INVALID_TRANSITION");
  await db.query("UPDATE beauty.academy_finance SET approved_at=NULL WHERE booking_id=$1", [f.booking]);
  await db.query("UPDATE beauty.academy_bookings SET checked_in_at=now() WHERE id=$1", [f.booking]);
  await expect(call(f.trainer, { ...f.payload, starts_at: days(6), ends_at: days(6.1) })).rejects.toThrow("INVALID_TRANSITION");
});

it.skipIf(process.env.GLOHAUS_NATIVE_DATABASE !== "1")("serialises a concurrent reservation against a changed learner schedule in PostgreSQL", async () => {
  const f = await fixture(), second = await fixture();
  await db.query("UPDATE beauty.academy_courses SET starts_at=$2,ends_at=$3 WHERE id=$1", [second.course, f.payload.starts_at, f.payload.ends_at]);
  const pool = new Pool({ host: "127.0.0.1", port: 5433, database: "glohaus_seller_validation", user: "postgres", password: "local-ci-fixture", max: 2 });
  const schedule = await pool.connect(), reservation = await pool.connect();
  try {
    for (const [client, actor, name] of [[schedule, f.trainer, "schedule-first"], [reservation, f.learner, "reservation-second"]] as const) {
      await client.query("BEGIN"); await client.query("SET LOCAL ROLE beauty_app");
      await client.query("SELECT set_config('app.auth_id',$1,true),set_config('application_name',$2,true)", [actor, name]);
    }
    await schedule.query("SELECT beauty.academy_manage($1,true,false)", [JSON.stringify(f.payload)]);
    const pending = reservation.query("SELECT beauty.academy_manage($1,true,false)", [JSON.stringify({ action: "book", id: second.course, payment_option: "full", agreement: "academy-draft-1" })]).then(() => false, () => true);
    let waiting = false;
    for (let n = 0; n < 40; n++) {
      const state = await db.query<{ waiting: boolean }>("SELECT EXISTS(SELECT FROM pg_stat_activity WHERE application_name='reservation-second' AND wait_event_type='Lock') AS waiting");
      if (state.rows[0].waiting) { waiting = true; break; }
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    expect(waiting).toBe(true); await schedule.query("COMMIT"); expect(await pending).toBe(true);
  } finally {
    await schedule.query("ROLLBACK"); await reservation.query("ROLLBACK");
    schedule.release(); reservation.release(); await pool.end();
  }
});

it("stores ordered sessions, audits intermediate changes and preserves first-session balance deadlines", async () => {
  const f = await fixture();
  const sessions = [
    { starts_at: f.payload.starts_at, ends_at: days(4.02) },
    { starts_at: days(4.04), ends_at: f.payload.ends_at },
  ];
  await call(f.trainer, { ...f.payload, sessions });
  const current = (await db.query<{sessions: {starts_at:string;ends_at:string}[];revision:number}>("SELECT sessions,revision FROM beauty.academy_courses WHERE id=$1", [f.course])).rows[0];
  expect(current.sessions).toEqual(sessions);
  const changed = [{ ...sessions[0], ends_at: days(4.03) }, sessions[1]];
  await call(f.trainer, { ...f.payload, revision: current.revision, sessions: changed });
  expect((await db.query<{sessions:{starts_at:string;ends_at:string}[]}>("SELECT sessions FROM beauty.academy_courses WHERE id=$1", [f.course])).rows[0].sessions).toEqual(changed);
  expect((await db.query<{n:number}>("SELECT count(*)::int AS n FROM beauty.academy_audit WHERE target=$1 AND action='courseSessions'", [f.course])).rows[0].n).toBe(2);
  const finance = (await db.query<{due_at:string}>("SELECT due_at FROM beauty.academy_finance WHERE booking_id=$1", [f.booking])).rows[0];
  expect(new Date(finance.due_at).getTime()).toBe(Date.parse(f.payload.starts_at)-86400000);
  await expect(call(f.trainer, { ...f.payload, revision: 3, starts_at: days(6), ends_at: days(6.1) })).rejects.toThrow('SESSION_DATES_REQUIRED');
});

it("rejects overlapping, unordered or mismatched programme dates atomically", async () => {
  const f = await fixture();
  for (const sessions of [
    [{ starts_at: f.payload.starts_at, ends_at: days(4.05) }, { starts_at: days(4.04), ends_at: f.payload.ends_at }],
    [{ starts_at: days(4.04), ends_at: f.payload.ends_at }, { starts_at: f.payload.starts_at, ends_at: days(4.02) }],
    [{ starts_at: days(5), ends_at: days(5.1) }],
  ]) await expect(call(f.trainer, { ...f.payload, sessions })).rejects.toThrow(/INVALID_SESSIONS|SESSION_BOUNDS_MISMATCH/);
  expect((await db.query('SELECT revision,sessions FROM beauty.academy_courses WHERE id=$1',[f.course])).rows[0]).toEqual({revision:1,sessions:null});
});

it('permits another course between sessions while rejecting a real teaching conflict',async()=>{
 const f=await fixture(),second=await fixture();
 const sessions=[{starts_at:f.payload.starts_at,ends_at:days(4.02)},{starts_at:days(4.04),ends_at:f.payload.ends_at}];
 await call(f.trainer,{...f.payload,sessions});
 await db.query('UPDATE beauty.academy_courses SET starts_at=$2,ends_at=$3 WHERE id=$1',[second.course,days(4.025),days(4.035)]);
 await expect(call(f.learner,{action:'book',id:second.course,payment_option:'full',agreement:'academy-draft-1'})).resolves.toBeTypeOf('string');
 const overlapping=await fixture();
 await db.query('UPDATE beauty.academy_courses SET starts_at=$2,ends_at=$3 WHERE id=$1',[overlapping.course,days(4.045),days(4.05)]);
 await expect(call(f.learner,{action:'book',id:overlapping.course,payment_option:'full',agreement:'academy-draft-1'})).rejects.toThrow('INVALID_TRANSITION');
});
