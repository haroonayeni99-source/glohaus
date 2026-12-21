import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { academyCheckout, academyProcessor } from "@/modules/academy/payments";

const db = await createTestDatabase();
const learner = "00000000-0000-4000-8000-000000000001";
const trainer = "00000000-0000-4000-8000-000000000002";
const owner = "00000000-0000-4000-8000-000000000003";
const course = "00000000-0000-4000-8000-000000000004";
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.exec(`
 INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES
 ('${learner}','learner','learner@example.test','Learner'), ('${trainer}','trainer','trainer@example.test','Trainer'),
 ('${owner}','owner','owner@example.test','Owner');
 INSERT INTO beauty.user_roles(user_id,role) VALUES ('${owner}','owner'), ('${learner}','customer');
 INSERT INTO beauty.professional_profiles(user_id) VALUES ('${trainer}');
 INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id,charges_enabled)
 SELECT id,'acct_testacademy',true FROM beauty.professional_profiles WHERE user_id='${trainer}';
 INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement)
 VALUES('${trainer}','trainer','Trainer','checks complete','verified',now()+interval '30 days','academy-draft-1');
 INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,deposit_pence,status)
 VALUES('${course}','${trainer}','Braiding class','Practice on a mannequin','Braiding','attendance',now()+interval '40 hours',now()+interval '42 hours','London',10,10010,2000,'published');`);
});
afterAll(() => db.close());

async function book(option = "deposit", source = "trainer") {
  return (
    await db.query<{ id: string }>(
      `INSERT INTO beauty.academy_bookings(course_id,trainer_id,learner_id,payment_option,source,agreement)
 VALUES($1,$2,$3,$4,$5,'academy-draft-1') RETURNING id`,
      [course, trainer, learner, option, source],
    )
  ).rows[0].id;
}
async function run(actor: string, sql: string, args: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(
      actor === "worker"
        ? "SET LOCAL ROLE beauty_payment_worker"
        : "SET LOCAL ROLE beauty_app",
    );
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [actor, actor === "owner" ? "true" : "false"],
    );
    return (
      await tx.query<{ value: unknown }>(
        "SELECT beauty." + sql + " AS value",
        args,
      )
    ).rows[0].value;
  });
}
function capture(id: string, intent: string, pence: number, stage = "initial") {
  return run("worker", "academy_record_payment($1,$2,$3,$4,$5)", [
    id,
    stage,
    pence,
    "cs_" + intent,
    intent,
  ]);
}

describe.sequential("Academy payment isolation and reconciliation", () => {
  it("keeps provider access closed by default and requires separate Klarna approval", () => {
    vi.stubEnv("ACADEMY_TEST_PAYMENTS", "false");
    vi.stubEnv("ACADEMY_KLARNA_APPROVED", "false");
    try {
      expect(() => academyProcessor()).toThrow();
      const quote = {
        method: "klarna",
        amount: 10010,
        stage: "initial",
        deadline: 2101,
      } as const;
      expect(() =>
        academyCheckout(course, quote, "https://example.test", 1),
      ).toThrow();
      vi.stubEnv("ACADEMY_KLARNA_APPROVED", "true");
      vi.stubEnv("ACADEMY_KLARNA_TEST_CONFIGURATION", "pmc_isolated_fixture");
      const first = academyCheckout(course, quote, "https://example.test", 1);
      expect(first.params.payment_method_types).toBeUndefined();
      expect(first.params.payment_method_configuration).toBe("pmc_isolated_fixture");
      expect(first.params.line_items?.[0].price_data?.unit_amount).toBe(10010);
      expect(first.params.expires_at).toBe(2101);
      expect(() =>
        academyCheckout(course, quote, "https://example.test", 2101),
      ).toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("binds quotes to learner, records deposits once, computes a 24-hour deadline and refuses unauthorised settlements", async () => {
    const id = await book();
    await expect(run("trainer", "academy_quote($1)", [id])).rejects.toThrow(
      "FORBIDDEN",
    );
    await expect(
      run("learner", "academy_record_payment($1,$2,$3,$4,$5)", [
        id,
        "initial",
        2000,
        "cs_bad",
        "pi_bad",
      ]),
    ).rejects.toThrow();
    expect(await run("learner", "academy_quote($1)", [id])).toMatchObject({
      stage: "initial",
      amount: 2000,
    });
    expect(await capture(id, "pi_first", 2000)).toBe("accepted");
    await db.query("SELECT set_config('app.auth_id','trainer',false)");
    expect((await db.query<{ summary: { providerPence: number } }>("SELECT beauty.academy_payment_summary($1) AS summary", [id])).rows[0].summary.providerPence).toBe(1700);
    await db.query("SELECT set_config('app.auth_id','',false)");
    expect(await capture(id, "pi_first", 2000)).toBe("seen");
    expect(await capture(id, "pi_duplicate", 2000)).toBe("refund");
    expect(
      (
        await db.query(
          "SELECT commission_rate,fee,paid,due_at=starts_at-interval '24 hours' AS correct FROM beauty.academy_finance f JOIN beauty.academy_bookings b ON b.id=f.booking_id JOIN beauty.academy_courses c ON c.id=b.course_id WHERE booking_id=$1",
          [id],
        )
      ).rows[0],
    ).toMatchObject({
      commission_rate: 15,
      fee: 1502,
      paid: 2000,
      correct: true,
    });
    expect(await run("worker", "academy_reminders()")).toBe(1);
    expect(await run("worker", "academy_reminders()")).toBe(0);
    expect(await run("learner", "academy_quote($1)", [id])).toMatchObject({
      stage: "balance",
      amount: 8010,
    });
    await expect(
      db.query(
        "UPDATE beauty.academy_bookings SET status='completed',attendance='attended',completion_evidence='Verified training completion' WHERE id=$1",
        [id],
      ),
    ).rejects.toThrow("PAYMENT_REQUIRED");
    expect(await capture(id, "pi_balance", 8010, "balance")).toBe("accepted");
    await expect(
      run("learner", "academy_settlement($1,'payout')", [id]),
    ).rejects.toThrow("FORBIDDEN");
    await expect(
      run("owner", "academy_settlement($1,'payout')", [id]),
    ).rejects.toThrow("INVALID_TRANSITION");
    await expect(
      run("owner", "academy_settlement($1,'refund')", [id]),
    ).rejects.toThrow("INVALID_TRANSITION");
    await db.query(
      "INSERT INTO beauty.academy_cases(booking_id,kind,reason,status) VALUES($1,'refund','Course cancelled','approved')",
      [id],
    );
    expect(
      await run("owner", "academy_settlement($1,'refund')", [id]),
    ).toMatchObject({
      receipts: [{ intent: "pi_balance" }, { intent: "pi_first" }],
    });
    for (const [intent, amount] of [
      ["pi_first", 2000],
      ["pi_balance", 8010],
    ]) {
      await run("worker", "academy_refund_result($1,$2,$3,'succeeded')", [
        intent,
        "re_" + intent,
        amount,
      ]);
    }
    expect(
      (
        await db.query(
          "SELECT settlement FROM beauty.academy_finance WHERE booking_id=$1",
          [id],
        )
      ).rows[0],
    ).toEqual({ settlement: "refunded" });
  });
  it("refunds late and mismatched captures without confirming a seat", async () => {
    const id = await book("klarna", "platform");
    expect(await capture(id, "pi_short", 100)).toBe("refund");
    await db.query(
      "UPDATE beauty.academy_bookings SET expires_at=now()-interval '1 minute' WHERE id=$1",
      [id],
    );
    expect(await capture(id, "pi_late", 10010)).toBe("refund");
  });
  it("releases overdue seats once and holds deposits for review", async () => {
    const id = await book();
    expect(await capture(id, "pi_due", 2000)).toBe("accepted");
    await db.query(
      "UPDATE beauty.academy_finance SET due_at=now()-interval '1 minute' WHERE booking_id=$1",
      [id],
    );
    await run("worker", "academy_reminders()");
    await run("worker", "academy_reminders()");
    expect(
      (
        await db.query(
          "SELECT b.status,c.status AS review,f.settlement FROM beauty.academy_bookings b JOIN beauty.academy_cases c ON c.booking_id=b.id JOIN beauty.academy_finance f ON f.booking_id=b.id WHERE b.id=$1",
          [id],
        )
      ).rows,
    ).toEqual([{ status: "cancelled", review: "open", settlement: "review" }]);
    expect(await capture(id, "pi_after_deadline", 8010, "balance")).toBe(
      "refund",
    );
  });
  it("requires an undisputed completed course and transfers only net earnings", async () => {
    const id = await book("full", "platform");
    expect(await capture(id, "pi_full", 10010)).toBe("accepted");
    await db.query(
      "UPDATE beauty.academy_courses SET starts_at=now()-interval '3 hours', ends_at=now()-interval '1 hour' WHERE id=$1",
      [course],
    );
    await db.query(
      "UPDATE beauty.academy_bookings SET status='completed',attendance='attended',completion_evidence='Verified training completion' WHERE id=$1",
      [id],
    );
    await db.query(
      "INSERT INTO beauty.academy_cases(booking_id,kind,reason) VALUES($1,'dispute','Under review')",
      [id],
    );
    await expect(
      run("owner", "academy_settlement($1,'payout')", [id]),
    ).rejects.toThrow("INVALID_TRANSITION");
    await db.query(
      "UPDATE beauty.academy_cases SET status='rejected' WHERE booking_id=$1",
      [id],
    );
    // A completed course is still pending during its 24-hour eligibility window.
    await expect(run("owner", "academy_settlement($1,'payout')", [id])).rejects.toThrow("INVALID_TRANSITION");
    await db.query("UPDATE beauty.academy_courses SET starts_at=now()-interval '27 hours',ends_at=now()-interval '25 hours' WHERE id=$1", [course]);
    expect(
      await run("owner", "academy_settlement($1,'payout')", [id]),
    ).toMatchObject({ amount: 7507, destination: "acct_testacademy" });
    expect(await run("worker", "academy_release_plan($1)", [id])).toMatchObject({ amount: 7507 });
    await run(
      "worker",
      "academy_transfer_result($1,'tr_sample','acct_testacademy',7507)",
      [id],
    );
    await expect(
      run("owner", "academy_settlement($1,'payout')", [id]),
    ).rejects.toThrow("INVALID_TRANSITION");
  });
});
