import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  person = crypto.randomUUID(),
  org = crypto.randomUUID();
const profiles = [crypto.randomUUID(), crypto.randomUUID()];
const applications: string[] = [];
async function as(who: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified','true',true)",
      [who],
    );
    return tx.query<{ data: unknown }>(sql, params);
  });
}
const decide = (id: string, decision: string, revision: number) =>
  as(
    "owner",
    "SELECT beauty.owner_decide_application($1,$2,'Reviewed experience and safety evidence',$3)",
    [id, decision, revision],
  );
const link = (id: string, who: string) =>
  as(who, "SELECT beauty.link_my_application($1,repeat('a',64))", [id]);
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,'trainer','trainer@example.test','Trainer'),($3,'organisation','organisation@example.test','Organisation')",
    [owner, person, org],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'professional'),($3,'professional')",
    [owner, person, org],
  );
  for (const [i, user] of [person, org].entries()) {
    await db.query(
      "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2)",
      [profiles[i], user],
    );
    const type = i ? "training organisation" : "independent trainer";
    const email = i ? "organisation@example.test" : "trainer@example.test";
    applications.push(
      (
        await db.query<{ id: string }>(
          "INSERT INTO beauty.support_requests(name,email,topic,reference,message,rate_key,access_hash) VALUES('Training studio',$1,'Professional account',$2,$3,repeat('b',64),repeat('a',64)) RETURNING id",
          [
            email,
            "Academy application: " + type,
            "Professional profile: " +
              profiles[i] +
              "\n\nExperience, demonstrations, teaching plan and safety evidence supplied.",
          ],
        )
      ).rows[0].id,
    );
  }
});
afterAll(() => db.close());
it("unlocks linked individual and organisation authoring from explicit approval with no commercial acceptance or invented qualifications", async () => {
  for (const [i, who] of ["trainer", "organisation"].entries()) {
    if (i === 0) await link(applications[i], who);
    await decide(applications[i], "approved", 0);
    if (i === 1) await link(applications[i], who);
  }
  const result = await db.query<{
    kind: string;
    status: string;
    agreement: null;
    accepted_at: null;
    verified_until: null;
    verified_qualifications: string;
  }>(
    "SELECT kind,status,agreement,accepted_at,verified_until,verified_qualifications FROM beauty.academy_trainers ORDER BY kind",
  );
  expect(result.rows).toEqual(
    ["partner", "trainer"].map((kind) => ({
      kind,
      status: "verified",
      agreement: null,
      accepted_at: null,
      verified_until: null,
      verified_qualifications: "",
    })),
  );
  await as("trainer", "SELECT beauty.academy_manage($1,false,false)", [
    JSON.stringify({
      action: "customise",
      name: "Approved educator",
      description: "Practical teaching",
      biography: "Experience-led educator",
      profile_image_url: null,
      cover_image_url: null,
      portfolio: [],
    }),
  ]);
  await as("organisation", "SELECT beauty.academy_manage($1,true,false)", [
    JSON.stringify({
      action: "saveInstructor",
      name: "Educator one",
      evidence: "Teaching demonstrations and safety evidence",
    }),
  ]);
  await expect(
    as("trainer", "SELECT beauty.sync_trainer_application($1)", [
      applications[0],
    ]),
  ).rejects.toThrow();
});
it("suspension removes catalogue visibility and authoring immediately while preserving records", async () => {
  const course = crypto.randomUUID();
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Makeup teaching','Safe practical teaching','Makeup artistry','attendance',now()+interval '2 days',now()+interval '2 days 2 hours','London',5,15000,'published')",
    [course, person],
  );
  expect(
    JSON.stringify(
      (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
        .rows[0].data,
    ),
  ).toContain(course);
  await expect(
    as("organisation", "SELECT beauty.academy_manage($1,true,false)", [
      JSON.stringify({
        action: "book",
        id: course,
        agreement: "academy-draft-1",
        payment_option: "full",
      }),
    ]),
  ).rejects.toThrow("COMMERCIAL_TERMS_REQUIRED");
  await decide(applications[0], "suspended", 1);
  expect(
    JSON.stringify(
      (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
        .rows[0].data,
    ),
  ).not.toContain(course);
  await expect(
    as("trainer", "SELECT beauty.academy_manage($1,false,false)", [
      JSON.stringify({
        action: "customise",
        name: "No longer authorised",
        portfolio: [],
      }),
    ]),
  ).rejects.toThrow("FORBIDDEN");
  expect(
    (
      await db.query("SELECT id FROM beauty.academy_courses WHERE id=$1", [
        course,
      ])
    ).rows,
  ).toHaveLength(1);
});
it("binding after approval reconciles once, and relinking an older approved application cannot undo a newer revocation", async () => {
  // Existing suspended application's receipt cannot undo that explicit decision.
  await link(applications[0], "trainer");
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.academy_trainers WHERE user_id=$1",
        [person],
      )
    ).rows[0].status,
  ).toBe("suspended");
  const newer = (
    await db.query<{ id: string }>(
      "INSERT INTO beauty.support_requests(name,email,topic,reference,message,rate_key,access_hash) SELECT name,email,topic,reference,message,rate_key,access_hash FROM beauty.support_requests WHERE id=$1 RETURNING id",
      [applications[1]],
    )
  ).rows[0].id;
  await link(newer, "organisation");
  await decide(newer, "approved", 0);
  await decide(newer, "revoked", 1);
  await link(applications[1], "organisation");
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.academy_trainers WHERE user_id=$1",
        [org],
      )
    ).rows[0].status,
  ).toBe("suspended");
});
