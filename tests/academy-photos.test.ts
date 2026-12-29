import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { photoSubmission } from "@/modules/academy/photos";
const db = await createTestDatabase();
const trainer = "00000000-0000-4000-8000-000000000091",
  owner = "00000000-0000-4000-8000-000000000092",
  stranger = "00000000-0000-4000-8000-000000000093",
  course = "00000000-0000-4000-8000-000000000094",
  photo = "00000000-0000-4000-8000-000000000095";
const submission = {
  courseId: course,
  id: photo,
  blobPath: `academy/photos/${trainer}/${photo}.webp`,
  kind: "certificate",
  altText: "Class certificate presentation",
  identifiablePeople: 1,
  consentReferences: ["PRIVATE record P001, permission for public use"],
  certificateDetailsHidden: true,
  consentConfirmed: true,
};
async function call(
  actor: string,
  sql: string,
  values: unknown[] = [],
  mfa = false,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [actor, String(mfa)],
    );
    return tx.query<{ data: unknown }>(sql, values);
  });
}
async function catalogue() {
  return (
    await call("", "SELECT beauty.academy_public_catalogue(false) AS data")
  ).rows[0].data as {
    courses: { photos: { id: string; url: string }[] }[];
    trainers: unknown[];
  };
}
async function decision(
  actor: string,
  action: string,
  checks = true,
  mfa = false,
) {
  return call(
    actor,
    "SELECT beauty.academy_photo_decision($1,$2)",
    [
      JSON.stringify({
        id: photo,
        action,
        reason: "Reviewed permission and redaction",
        checks,
      }),
      actor === "photo-owner",
    ],
    mfa,
  );
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'photo-trainer','trainer@example.test','Trainer'),($2,'photo-owner','owner@example.test','Owner'),($3,'photo-stranger','stranger@example.test','Stranger')",
    [trainer, owner, stranger],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [owner],
  );
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement,profile_image_url,portfolio) VALUES($1,'trainer','Studio','PRIVATE identity record','verified',now()+interval '60 days','academy-draft-1','https://unreviewed.test/photo.webp','[{\"type\":\"image\",\"url\":\"https://unreviewed.test/class.webp\"}]')",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status,image_url) VALUES($1,$2,'Makeup masterclass','Practical makeup teaching','Makeup artistry','attendance',now()+interval '2 days',now()+interval '2 days 2 hours','London',5,15000,'published','https://unreviewed.test/course.webp')",
    [course, trainer],
  );
});
afterAll(() => db.close());
it("requires every person’s permission and hidden certificate details", () => {
  const v = {
    courseId: course,
    kind: "certificate",
    altText: submission.altText,
    identifiablePeople: 1,
    consentReferences: submission.consentReferences,
    consentConfirmed: true,
    certificateDetailsHidden: true,
    base64: "AAAA",
  };
  expect(photoSubmission.safeParse(v).success).toBe(true);
  for (const patch of [
    { consentConfirmed: false },
    { consentReferences: [] },
    { certificateDetailsHidden: false },
  ])
    expect(photoSubmission.safeParse({ ...v, ...patch }).success).toBe(false);
});
it("rejects strangers and missing consent at the database boundary", async () => {
  await expect(
    call("photo-stranger", "SELECT beauty.academy_photo_register($1)", [
      JSON.stringify(submission),
    ]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    call("photo-trainer", "SELECT beauty.academy_photo_register($1)", [
      JSON.stringify({ ...submission, consentConfirmed: false }),
    ]),
  ).rejects.toThrow("INVALID_REQUEST");
});
it("keeps new photos private until independent Owner MFA review", async () => {
  await call("photo-trainer", "SELECT beauty.academy_photo_register($1)", [
    JSON.stringify(submission),
  ]);
  expect((await catalogue()).courses[0].photos).toEqual([]);
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        photo,
      ])
    ).rows[0].data,
  ).toBeNull();
  await expect(decision("photo-trainer", "approve")).rejects.toThrow(
    "FORBIDDEN",
  );
  await expect(decision("photo-owner", "approve")).rejects.toThrow();
  await expect(decision("photo-owner", "approve", false, true)).rejects.toThrow(
    "FORBIDDEN",
  );
  await decision("photo-owner", "approve", true, true);
  const data = await catalogue();
  expect(data.courses[0].photos[0].url).toBe(`/api/academy/photos/${photo}`);
  for (const text of [
    "PRIVATE",
    "consent_references",
    "blob_path",
    "unreviewed.test",
  ])
    expect(JSON.stringify(data)).not.toContain(text);
});
it("denies direct table and private image access to other accounts", async () => {
  await expect(
    call(
      "photo-stranger",
      "SELECT beauty.academy_photo_private_path($1,false)",
      [photo],
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    call("photo-trainer", "SELECT * FROM beauty.academy_photos"),
  ).rejects.toThrow();
  await expect(
    call("", "SELECT beauty.academy_unreviewed_catalogue(false)"),
  ).rejects.toThrow();
});
it("removes public photos immediately after withdrawal, including during provider expiry", async () => {
  await db.query(
    "UPDATE beauty.academy_trainers SET verified_until=now()-interval '1 day' WHERE user_id=$1",
    [trainer],
  );
  await decision("photo-trainer", "withdraw");
  await db.query(
    "UPDATE beauty.academy_trainers SET verified_until=now()+interval '60 days' WHERE user_id=$1",
    [trainer],
  );
  expect((await catalogue()).courses[0].photos).toEqual([]);
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        photo,
      ])
    ).rows[0].data,
  ).toBeNull();
  await expect(decision("photo-owner", "approve", true, true)).rejects.toThrow(
    "FORBIDDEN",
  );
});
