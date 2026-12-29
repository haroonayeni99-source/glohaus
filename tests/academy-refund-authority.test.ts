import { afterAll, beforeAll, expect, it } from "vitest";
import { applyTestMigrations, createTestDatabase } from "./test-database";
const db = await createTestDatabase();
const admin = crypto.randomUUID();
const trainer = "00000000-0000-4000-8000-000000000021",
  learner = "00000000-0000-4000-8000-000000000022",
  owner = "00000000-0000-4000-8000-000000000023",
  course = "00000000-0000-4000-8000-000000000024";
let booking: string;
async function run(actor: string, sql: string, values: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(
      actor === "worker"
        ? "SET LOCAL ROLE beauty_payment_worker"
        : "SET LOCAL ROLE beauty_app",
    );
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [actor, String(actor === "owner" || actor === "admin")],
    );
    return (
      await tx.query<{ result: unknown }>(
        `SELECT beauty.${sql} AS result`,
        values,
      )
    ).rows[0].result;
  });
}
async function manage(actor: string, p: unknown) {
  return run(actor, "academy_manage($1,false,false)", [JSON.stringify(p)]);
}
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [trainer, "trainer"],
    [learner, "learner"],
    [owner, "owner"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$3,$2)",
      [id, name, name + "@example.test"],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [owner],
  );
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'admin','admin@example.test','Admin')",
    [admin],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'admin')",
    [admin],
  );
  await run(
    "owner",
    "owner_set_admin_access($1,true,ARRAY['refunds.authorise'],0)",
    [admin],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(user_id) VALUES($1)",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id,charges_enabled) SELECT id,'acct_refundfixture',true FROM beauty.professional_profiles WHERE user_id=$1",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Trainer','Verified references','verified',now()+interval '30 days','academy-draft-1')",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Refund fixture','A supervised training session','Braiding','attendance',now()+interval '48 hours',now()+interval '50 hours','London',4,10000,'published')",
    [course, trainer],
  );
  booking = (
    await db.query<{ id: string }>(
      "INSERT INTO beauty.academy_bookings(course_id,trainer_id,learner_id,payment_option,source,agreement) VALUES($1,$2,$3,'full','platform','academy-draft-1') RETURNING id",
      [course, trainer, learner],
    )
  ).rows[0].id;
  await run(
    "worker",
    "academy_record_payment($1,'initial',10000,'cs_partial','pi_partial')",
    [booking],
  );
});
afterAll(() => db.close());

let caseId: string, operation: string;
it("reserves original booking authority and replays the same operations", async () => {
  caseId = (await manage("learner", {
    action: "case",
    id: booking,
    kind: "refund",
    reason: "Partial refund requested for training",
  })) as string;
  await expect(
    run(
      "learner",
      "academy_authorise_refund($1,4000,'Reviewed refund evidence and eligibility')",
      [booking],
    ),
  ).rejects.toThrow("FORBIDDEN");
  const plan = (await run(
    "admin",
    "academy_authorise_refund($1,4000,'Reviewed refund evidence and eligibility')",
    [booking],
  )) as { operations: { id: string; amount: number }[] };
  expect(plan.operations).toMatchObject([{ amount: 4000 }]);
  operation = plan.operations[0].id;
  const replay = (await run(
    "admin",
    "academy_authorise_refund($1,4000,'Reviewed refund evidence and eligibility')",
    [booking],
  )) as typeof plan;
  expect(replay.operations[0].id).toBe(operation);
  expect(
    (
      await db.query(
        "SELECT s.kind,s.original_id,r.amount_pence::int AS amount FROM beauty.refund_authority_sources s JOIN beauty.refund_authority_reservations r ON r.source_id=s.id WHERE s.original_id=$1",
        [booking],
      )
    ).rows,
  ).toEqual([{ kind: "academy_booking", original_id: booking, amount: 4000 }]);
});
it("aggregates later decisions, rolls back excess and retains Owner eligibility limits", async () => {
  await run(
    "worker",
    "academy_refund_operation_result($1,'pi_partial','re_authority',4000,'succeeded')",
    [operation],
  );
  await db.query(
    "UPDATE beauty.academy_cases SET status='open',approved_refund_pence=NULL WHERE id=$1",
    [caseId],
  );
  await expect(
    run(
      "admin",
      "academy_authorise_refund($1,2000,'Reviewed subsequent refund evidence and eligibility')",
      [booking],
    ),
  ).rejects.toThrow("OWNER_REFUND_APPROVAL_REQUIRED");
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.academy_cases WHERE id=$1",
        [caseId],
      )
    ).rows[0].status,
  ).toBe("open");
  const plan = (await run(
    "owner",
    "academy_authorise_refund($1,2000,'Owner reviewed subsequent refund evidence')",
    [booking],
  )) as { operations: { amount: number }[] };
  expect(plan.operations).toMatchObject([{ amount: 2000 }]);
  await expect(
    run(
      "owner",
      "academy_authorise_refund($1,99999,'Owner reviewed subsequent refund evidence')",
      [booking],
    ),
  ).rejects.toThrow();
});
