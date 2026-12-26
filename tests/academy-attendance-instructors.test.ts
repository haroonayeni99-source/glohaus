import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { academyAction } from "@/modules/academy/contract";

const db = await createTestDatabase();
const ids = Object.fromEntries(["owner", "learner", "organisation", "stranger"].map((name, i) => [name, `00000000-0000-4000-8000-${String(i + 11).padStart(12, "0")}`]));
let course: string, booking: string;
async function call(who: string, payload?: unknown, overview = false, existing = true) {
  return db.transaction(async tx => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)", [who, String(who === "owner")]);
    if (overview) return (await tx.query<{ data: Record<string, unknown> }>("SELECT beauty.academy_overview($1,$2,true) AS data", [who === "owner", existing])).rows[0].data;
    return (await tx.query<{ id: string }>("SELECT beauty.academy_manage($1,true,false) AS id", [JSON.stringify(academyAction.parse(payload))])).rows[0].id;
  });
}
async function worker(sql: string, values: unknown[] = []) {
  return db.transaction(async tx => { await tx.exec("SET LOCAL ROLE beauty_payment_worker"); return tx.query(sql, values); });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [name, id] of Object.entries(ids)) await db.query("INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$3,$2)", [id, name, name + "@example.test"]);
  await db.query("INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')", [ids.owner]);
  await db.query("INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'partner','Organisation','Verification references','verified',now()+interval '30 days','academy-draft-1')", [ids.organisation]);
});
afterAll(() => db.close());
it("lets a verified organisation manage instructors, requires independent Owner review and prevents cross-organisation edits", async () => {
  const instructor = await call("organisation", { action: "saveInstructor", name: "Instructor One", evidence: "Insurance and syllabus references" }) as string;
  await expect(call("stranger", { action: "saveInstructor", id: instructor, name: "Intruder", evidence: "Unrelated references" })).rejects.toThrow("FORBIDDEN");
  const verification = { action: "verifyInstructor", id: instructor, status: "verified", verified_until: new Date(Date.now() + 25 * 86400000).toISOString(), checks: true, reason: "Evidence checked independently" };
  await expect(call("organisation", verification)).rejects.toThrow("FORBIDDEN");
  await call("owner", verification);
  course = await call("organisation", { action: "save", title: "Organisation braiding", description: "Training with supervised practice", category: "Braiding", qualification: "attendance", accreditation: null, starts_at: new Date(Date.now() + 86400000).toISOString(), ends_at: new Date(Date.now() + 90000000).toISOString(), venue: "London training venue", capacity: 4, price_pence: 10000, deposit_pence: null, instructor_id: instructor, level: "Beginner", format: "in_person", learning_outcomes: "Section and braid a mannequin", requirements: "Bring a mannequin", cancellation_terms: "Reviewed cancellation terms apply" }) as string;
  await call("owner", { action: "publish", id: course, revision: 1, checks: true, reason: "Trainer venue and course checked" });
  booking = await call("learner", { action: "book", id: course, payment_option: "full", agreement: "academy-draft-1" }) as string;
  await worker("SELECT beauty.academy_record_payment($1,'initial',10000,'cs_checkin','pi_checkin')", [booking]);
  expect((await call("stranger", undefined, true, false) as {courses:unknown[]}).courses).toHaveLength(1);
  await call("owner", { ...verification, status: "suspended", verified_until: null });
  expect((await call("stranger", undefined, true, false) as {courses:unknown[]}).courses).toHaveLength(0);
  expect((await call("learner", undefined, true) as {courses:unknown[]}).courses).toHaveLength(1);
  await call("owner", verification);
  const secret = (await db.query<{ check_in_code: string }>("SELECT check_in_code FROM beauty.academy_bookings WHERE id=$1", [booking])).rows[0].check_in_code;
  for (const who of ["owner", "organisation"]) {
    const data = await call(who, undefined, true) as { bookings: { check_in_code: string | null }[] };
    expect(data.bookings[0].check_in_code).toBeNull();
  }
  expect((await call("learner", undefined, true) as { bookings: { check_in_code: string }[] }).bookings[0].check_in_code).toBe(secret);
  await expect(call("stranger", { action: "checkIn", id: booking, code: secret })).rejects.toThrow("FORBIDDEN");
  await db.query("UPDATE beauty.academy_courses SET starts_at=now()-interval '1 minute',ends_at=now()+interval '1 hour' WHERE id=$1", [course]);
  await expect(call("organisation", { action: "checkIn", id: booking, code: crypto.randomUUID() })).rejects.toThrow("INVALID_TRANSITION");
  await call("organisation", { action: "checkIn", id: booking, code: secret });
  await call("organisation", { action: "checkIn", id: booking, code: secret });
  expect((await db.query("SELECT checked_in_at IS NOT NULL AS checked FROM beauty.academy_bookings WHERE id=$1", [booking])).rows[0]).toEqual({ checked: true });
});
it("records completion during a complaint without clearing the hold and does not require a learner response", async () => {
  const complaint = await call("learner", { action: "case", id: booking, kind: "dispute", reason: "Please review this training booking" });
  await db.query("UPDATE beauty.academy_courses SET starts_at=now()-interval '27 hours',ends_at=now()-interval '25 hours' WHERE id=$1", [course]);
  await call("organisation", { action: "attendance", id: booking, attendance: "attended" });
  expect((await db.query("SELECT settlement FROM beauty.academy_finance WHERE booking_id=$1", [booking])).rows[0]).toEqual({ settlement: "review" });
  await call("owner", { action: "resolve", id: complaint, status: "resolved", reason: "Evidence supports completion" });
  expect((await db.query("SELECT learner_confirmed_at,attendance FROM beauty.academy_bookings WHERE id=$1", [booking])).rows[0]).toEqual({ learner_confirmed_at: null, attendance: "attended" });
  expect((await worker("SELECT beauty.academy_completion_review() AS reviewed")).rows[0]).toEqual({ reviewed: 0 });
});
it("flags missing completion evidence once and denies direct runtime table access", async () => {
  await db.query("UPDATE beauty.academy_bookings SET checked_in_at=NULL WHERE id=$1", [booking]);
  expect((await worker("SELECT beauty.academy_completion_review() AS reviewed")).rows[0]).toEqual({ reviewed: 1 });
  expect((await worker("SELECT beauty.academy_completion_review() AS reviewed")).rows[0]).toEqual({ reviewed: 0 });
  // A missing-evidence case is separate from the previously resolved customer complaint.
  // The safety guard still blocks a new transfer without evidence.
  await expect(db.query("UPDATE beauty.academy_finance SET settlement='transferring' WHERE booking_id=$1", [booking])).rejects.toThrow("COMPLETION_EVIDENCE_REQUIRED");
  await expect(db.transaction(async tx => { await tx.exec("SET LOCAL ROLE beauty_app"); await tx.query("SELECT * FROM beauty.academy_instructors"); })).rejects.toThrow();
});
