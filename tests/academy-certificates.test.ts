import { afterAll, beforeAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase(),
  trainer = crypto.randomUUID(),
  learner = crypto.randomUUID(),
  owner = crypto.randomUUID(),
  other = crypto.randomUUID(),
  course = crypto.randomUUID(),
  booking = crypto.randomUUID();
let certificate: string;
async function as(
  who: string,
  sql: string,
  params: unknown[] = [],
  mfa = false,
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
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [trainer, "trainer"],
    [learner, "learner"],
    [owner, "owner"],
    [other, "other"],
  ])
    await db.query(
      "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$2||'@example.test',$2)",
      [id, name],
    );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [owner],
  );
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,agreement) VALUES($1,'trainer','Training provider','Experience evidence','verified',NULL)",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Practical learning','Safe practical training','Braiding','completion',now()-interval '3 days',now()-interval '2 days','London',5,10000,'published')",
    [course, trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_bookings(id,course_id,trainer_id,learner_id,status,payment_option,source,attendance,agreement,checked_in_at) VALUES($1,$2,$3,$4,'completed','full','platform','attended','academy-draft-1',now()-interval '3 days')",
    [booking, course, trainer, learner],
  );
});
afterAll(() => db.close());
it("issues only for the actual learner after confirmed attendance and evidenced completion, and replays once", async () => {
  await expect(
    as("other", "SELECT beauty.academy_issue_certificate($1)", [booking]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("learner", "SELECT beauty.academy_issue_certificate($1)", [booking]),
  ).rejects.toThrow("CERTIFICATE_NOT_AVAILABLE");
  await as("learner", "SELECT beauty.academy_review_action($1)", [
    JSON.stringify({
      action: "review",
      booking_id: booking,
      rating: 5,
      body: "Useful supervised practice",
    }),
  ]);
  certificate = (
    await as("learner", "SELECT beauty.academy_issue_certificate($1) AS id", [
      booking,
    ])
  ).rows[0].id;
  expect(
    (
      await as("learner", "SELECT beauty.academy_issue_certificate($1) AS id", [
        booking,
      ])
    ).rows[0].id,
  ).toBe(certificate);
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.academy_audit WHERE action='issueCertificate' AND target=$1",
        [certificate],
      )
    ).rows,
  ).toHaveLength(1);
  const data = (
    await as("learner", "SELECT beauty.academy_certificate($1) AS data", [
      certificate,
    ])
  ).rows[0].data;
  expect(data).toMatchObject({
    learner_name: "learner",
    course_title: "Practical learning",
    certificate_type: "completion",
    revoked_at: null,
  });
  expect(JSON.stringify(data)).not.toContain(booking);
  expect(JSON.stringify(data)).not.toContain("@example.test");
  await expect(
    as("other", "SELECT beauty.academy_certificate($1)", [certificate]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("learner", "SELECT * FROM beauty.academy_certificates"),
  ).rejects.toThrow();
});
it("requires Owner MFA and a reason for revocation and preserves an immutable issued snapshot", async () => {
  await db.query(
    "UPDATE beauty.academy_courses SET title='Changed title' WHERE id=$1",
    [course],
  );
  expect(
    (
      await as("learner", "SELECT beauty.academy_certificate($1) AS data", [
        certificate,
      ])
    ).rows[0].data,
  ).toMatchObject({ course_title: "Practical learning" });
  await expect(
    as(
      "owner",
      "SELECT beauty.owner_revoke_academy_certificate($1,'Attendance evidence withdrawn')",
      [certificate],
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "owner",
      "SELECT beauty.owner_revoke_academy_certificate($1,'')",
      [certificate],
      true,
    ),
  ).rejects.toThrow("INVALID_REQUEST");
  await as(
    "owner",
    "SELECT beauty.owner_revoke_academy_certificate($1,'Attendance evidence withdrawn')",
    [certificate],
    true,
  );
  expect(
    (
      await as("learner", "SELECT beauty.academy_certificate($1) AS data", [
        certificate,
      ])
    ).rows[0].data,
  ).toMatchObject({
    revoked_at: expect.any(String),
    revocation_reason: "Attendance evidence withdrawn",
  });
  expect(
    (
      await as("learner", "SELECT beauty.academy_issue_certificate($1) AS id", [
        booking,
      ])
    ).rows[0].id,
  ).toBe(certificate);
});
it("does not manufacture an external awarding-body certificate or issue when no certificate is offered", async () => {
  for (const type of ["accredited", "none"]) {
    const c = crypto.randomUUID(),
      b = crypto.randomUUID();
    await db.query(
      "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,accreditation,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Other learning','Safe practical training','Braiding',$3,$4,now()-interval '3 days',now()-interval '2 days','London',5,10000,'published')",
      [
        c,
        trainer,
        type,
        type === "accredited" ? "External body reference" : null,
      ],
    );
    await db.query(
      "INSERT INTO beauty.academy_bookings(id,course_id,trainer_id,learner_id,status,payment_option,source,attendance,agreement,checked_in_at,learner_confirmed_at) VALUES($1,$2,$3,$4,'completed','full','platform','attended','academy-draft-1',now(),now())",
      [b, c, trainer, learner],
    );
    await expect(
      as("learner", "SELECT beauty.academy_issue_certificate($1)", [b]),
    ).rejects.toThrow("CERTIFICATE_NOT_AVAILABLE");
  }
});
