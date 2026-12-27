import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase(),
  owner = crypto.randomUUID(),
  admin = crypto.randomUUID(),
  trainer = crypto.randomUUID(),
  learner = crypto.randomUUID(),
  course = crypto.randomUUID(),
  recognised = crypto.randomUUID();
let certificate: string;
async function as(
  who: string,
  sql: string,
  params: unknown[] = [],
  mfa = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return tx.query<{ id: string; data: unknown }>(sql, params);
  });
}
const grant = (permissions: string[], revision: number) =>
  as("owner", "SELECT beauty.owner_set_admin_access($1,true,$2,$3)", [
    admin,
    permissions,
    revision,
  ]);
const publish = (
  why = "Reviewed submitted course and applicable safety evidence",
) =>
  as("admin", "SELECT beauty.academy_manage($1,false,false)", [
    JSON.stringify({
      action: "publish",
      id: course,
      revision: 1,
      checks: true,
      reason: why,
    }),
  ]);
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [owner, "owner"],
    [admin, "admin"],
    [trainer, "trainer"],
    [learner, "learner"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$2||'@example.test',$2)",
      [id, name],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'admin')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,agreement) VALUES($1,'trainer','Educator','Experience and demonstrations','verified',NULL)",
    [trainer],
  );
  for (const [id, type, claim, days] of [
    [course, "attendance", null, 3],
    [recognised, "accredited", "Awarding body reference", 5],
  ] as const)
    await db.query(
      "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,accreditation,starts_at,ends_at,venue,capacity,price_pence,learning_outcomes,cancellation_terms) VALUES($1,$2,'Practical teaching','Safe supervised practical teaching','Braiding',$3,$4,now()+($5||' days')::interval,now()+($5||' days 2 hours')::interval,'London',5,10000,'Safe practical learning outcomes','Contact the provider for cancellation.')",
      [id, trainer, type, claim, String(days)],
    );
  await as("trainer", "SELECT beauty.academy_recognition_action($1)", [
    JSON.stringify({
      action: "submitRecognition",
      course_id: recognised,
      evidence: "Specific external course recognition evidence",
    }),
  ]);
});
afterAll(() => db.close());
it("requires course permission, independent target, meaningful reason and retains publication checks", async () => {
  await expect(publish()).rejects.toThrow("FORBIDDEN");
  await grant(["courses.manage"], 0);
  await expect(publish("short")).rejects.toThrow("EXPLANATION_REQUIRED");
  await publish();
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.academy_courses WHERE id=$1",
        [course],
      )
    ).rows[0].status,
  ).toBe("published");
  await expect(publish()).rejects.toThrow("INVALID_TRANSITION");
  await expect(
    as("admin", "SELECT beauty.academy_recognition_action($1)", [
      JSON.stringify({
        action: "decideRecognition",
        course_id: recognised,
        revision: 1,
        status: "verified",
        reason: "Reviewed awarding body course recognition evidence",
        expires_at: null,
      }),
    ]),
  ).rejects.toThrow("FORBIDDEN");
});
it("grants separate certificate evidence decisions while keeping Owner-only lists and settings private", async () => {
  await grant(["certificates.review"], 1);
  await expect(
    as("admin", "SELECT beauty.admin_course_overview()"),
  ).rejects.toThrow("FORBIDDEN");
  expect(
    (await as("admin", "SELECT beauty.admin_course_recognitions() AS data"))
      .rows[0].data,
  ).toMatchObject([{ course_id: recognised, status: "pending" }]);
  await as("admin", "SELECT beauty.academy_recognition_action($1)", [
    JSON.stringify({
      action: "decideRecognition",
      course_id: recognised,
      revision: 1,
      status: "verified",
      reason: "Reviewed awarding body course recognition evidence",
      expires_at: null,
    }),
  ]);
  await expect(
    as("admin", "SELECT beauty.owner_academy_certificates()"),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("admin", "SELECT beauty.owner_refund_authority_limits(100000,100000)"),
  ).rejects.toThrow("FORBIDDEN");
});
it("allows scoped certificate revocation, denies missing MFA and protects Owner/self course records", async () => {
  const past = crypto.randomUUID(),
    booking = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Completed learning','Safe supervised practical training','Braiding','attendance',now()-interval '3 days',now()-interval '2 days','London',5,10000,'published')",
    [past, trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_bookings(id,course_id,trainer_id,learner_id,status,payment_option,source,attendance,agreement,checked_in_at,learner_confirmed_at) VALUES($1,$2,$3,$4,'completed','full','platform','attended','academy-draft-1',now(),now())",
    [booking, past, trainer, learner],
  );
  certificate = (
    await as("learner", "SELECT beauty.academy_issue_certificate($1) AS id", [
      booking,
    ])
  ).rows[0].id;
  await expect(
    as(
      "admin",
      "SELECT beauty.owner_revoke_academy_certificate($1,'Attendance evidence was withdrawn after review')",
      [certificate],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  await as(
    "admin",
    "SELECT beauty.owner_revoke_academy_certificate($1,'Attendance evidence was withdrawn after review')",
    [certificate],
  );
  expect(
    (
      await db.query<{ revoked_by: string }>(
        "SELECT revoked_by FROM beauty.academy_certificates WHERE id=$1",
        [certificate],
      )
    ).rows[0].revoked_by,
  ).toBe(admin);
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,agreement) VALUES($1,'trainer','Owner educator','Experience evidence','verified',NULL)",
    [owner],
  );
  await db.query(
    "UPDATE beauty.academy_courses SET trainer_id=$1 WHERE id=$2",
    [owner, recognised],
  );
  await expect(
    as("admin", "SELECT beauty.academy_recognition_action($1)", [
      JSON.stringify({
        action: "decideRecognition",
        course_id: recognised,
        revision: 2,
        status: "revoked",
        reason: "Cannot manage Owner course evidence",
        expires_at: null,
      }),
    ]),
  ).rejects.toThrow("FORBIDDEN");
  expect(
    (await as("admin", "SELECT beauty.admin_course_recognitions() AS data"))
      .rows[0].data,
  ).toEqual([]);
});
