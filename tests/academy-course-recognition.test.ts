import { afterAll, beforeAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const trainer = crypto.randomUUID(),
  owner = crypto.randomUUID(),
  other = crypto.randomUUID(),
  course = crypto.randomUUID();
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
    return tx.query<{ data: unknown }>(sql, params);
  });
}
const action = (who: string, body: unknown, mfa = false) =>
  as(
    who,
    "SELECT beauty.academy_recognition_action($1)",
    [JSON.stringify(body)],
    mfa,
  );
const publish = () =>
  as("trainer", "SELECT beauty.academy_manage($1,false,false)", [
    JSON.stringify({ action: "publishCourse", id: course, revision: 1 }),
  ]);
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [trainer, "trainer"],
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
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,agreement,verified_qualifications) VALUES($1,'trainer','Educator','Platform evidence','verified',NULL,'Existing trainer qualification')",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,accreditation,starts_at,ends_at,venue,capacity,price_pence,learning_outcomes,cancellation_terms) VALUES($1,$2,'Practical teaching','Safe practical teaching','Braiding','accredited','Example awarding body reference',now()+interval '3 days',now()+interval '3 days 2 hours','London classroom',5,10000,'Teach safe practical techniques.','Contact the trainer for cancellation.')",
    [course, trainer],
  );
});
afterAll(() => db.close());
it("requires course-specific applicant evidence and an independent Owner decision, not a trainer qualification", async () => {
  await expect(publish()).rejects.toThrow("PUBLICATION_REQUIREMENTS");
  await expect(
    action("other", {
      action: "submitRecognition",
      course_id: course,
      evidence: "Private awarding-body evidence reference",
    }),
  ).rejects.toThrow("FORBIDDEN");
  await action("trainer", {
    action: "submitRecognition",
    course_id: course,
    evidence: "Private awarding-body evidence reference",
  });
  const decision = {
    action: "decideRecognition",
    course_id: course,
    revision: 1,
    status: "verified",
    reason: "Awarding-body evidence reviewed for this course",
    expires_at: null,
  };
  await expect(action("trainer", decision, true)).rejects.toThrow("FORBIDDEN");
  await expect(action("owner", decision)).rejects.toThrow("FORBIDDEN");
  await expect(
    action("owner", { ...decision, revision: 2 }, true),
  ).rejects.toThrow("REVISION_CONFLICT");
  await expect(
    action("owner", { ...decision, reason: "" }, true),
  ).rejects.toThrow("INVALID_REQUEST");
  await action("owner", decision, true);
  await publish();
  const data = (
    await as("", "SELECT beauty.academy_public_catalogue(false) AS data")
  ).rows[0].data;
  expect(JSON.stringify(data)).toContain(course);
  expect(JSON.stringify(data)).not.toContain("Private awarding-body evidence");
  expect(
    JSON.stringify(
      (
        await as(
          "other",
          "SELECT beauty.academy_recognition_list(false) AS data",
        )
      ).rows[0].data,
    ),
  ).not.toContain(course);
});
it("invalidates recognition on material course changes and requires fresh evidence and review", async () => {
  await db.query(
    "UPDATE beauty.academy_courses SET description='Changed syllabus requiring independent recognition review',revision=revision+1 WHERE id=$1",
    [course],
  );
  expect(
    JSON.stringify(
      (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
        .rows[0].data,
    ),
  ).not.toContain(course);
  expect(
    (
      await as(
        "trainer",
        "SELECT beauty.academy_recognition_list(false) AS data",
      )
    ).rows[0].data,
  ).toMatchObject([{ status: "verified", current: false }]);
  await action("trainer", {
    action: "submitRecognition",
    course_id: course,
    evidence: "Updated external evidence for the revised syllabus",
  });
  const decision = {
    action: "decideRecognition",
    course_id: course,
    revision: 3,
    status: "verified",
    reason: "Updated syllabus recognised by the awarding body",
    expires_at: new Date(Date.now() + 86400000).toISOString(),
  };
  await expect(action("owner", decision, true)).rejects.toThrow(
    "INVALID_REQUEST",
  );
  await action("owner", { ...decision, expires_at: null }, true);
  expect(
    JSON.stringify(
      (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
        .rows[0].data,
    ),
  ).toContain(course);
});
it("supports completion and no-certificate courses without claiming external recognition", async () => {
  for (const [i, type] of ["completion", "none"].entries()) {
    const id = crypto.randomUUID();
    await db.query(
      "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,learning_outcomes,cancellation_terms) VALUES($1,$2,'Practical teaching','Safe practical teaching','Braiding',$3,now()+($4||' days')::interval,now()+($4||' days 2 hours')::interval,'London',5,10000,'Teach safe practical techniques.','Contact the trainer for cancellation.')",
      [id, trainer, type, String(5 + i)],
    );
    await as("trainer", "SELECT beauty.academy_manage($1,false,false)", [
      JSON.stringify({ action: "publishCourse", id, revision: 1 }),
    ]);
    expect(
      JSON.stringify(
        (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
          .rows[0].data,
      ),
    ).toContain(id);
  }
});
