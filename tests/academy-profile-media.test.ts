import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { publicAcademyProjection } from "@/modules/academy/public-projection";
import { photoSubmission } from "@/modules/academy/photos";
const db = await createTestDatabase();
const trainer = "00000000-0000-4000-8000-000000000091",
  owner = "00000000-0000-4000-8000-000000000092",
  stranger = "00000000-0000-4000-8000-000000000093",
  course = "00000000-0000-4000-8000-000000000094";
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

const profilePayload = (id: string, destination = "profile") => ({
  id,
  trainerId: trainer,
  destination,
  blobPath: `academy/photos/${trainer}/${id}.webp`,
  kind: "class",
  altText: "Educator public portrait",
  identifiablePeople: 1,
  consentReferences: ["PRIVATE permission for public profile use"],
  consentConfirmed: true,
  certificateDetailsHidden: false,
});
const submit = (who: string, p: unknown) =>
  call(who, "SELECT beauty.academy_photo_register($1) AS data", [
    JSON.stringify(p),
  ]);
const decide = (who: string, id: string, action = "approve", mfa = false) =>
  call(
    who,
    "SELECT beauty.academy_photo_decision($1,$2)",
    [
      JSON.stringify({
        id,
        action,
        checks: true,
        reason: "Reviewed specific public use and permission",
      }),
      who === "photo-owner",
    ],
    mfa,
  );
it("binds consent to the approved actor and requires independent Owner MFA", async () => {
  const id = crypto.randomUUID(),
    p = profilePayload(id);
  expect(
    photoSubmission.safeParse({
      trainerId: trainer,
      destination: "profile",
      kind: "class",
      altText: p.altText,
      identifiablePeople: 1,
      consentReferences: p.consentReferences,
      consentConfirmed: true,
      certificateDetailsHidden: false,
      base64: "AAAA",
    }).success,
  ).toBe(true);
  await expect(submit("photo-stranger", p)).rejects.toThrow("FORBIDDEN");
  await expect(
    submit("photo-trainer", { ...p, consentReferences: [] }),
  ).rejects.toThrow("INVALID_REQUEST");
  await submit("photo-trainer", p);
  await expect(
    call("photo-stranger", "SELECT beauty.academy_photo_decision($1,NULL)", [
      JSON.stringify({
        id,
        action: "withdraw",
        reason: "Unrelated actor attempting withdrawal",
      }),
    ]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(decide("photo-trainer", id)).rejects.toThrow("FORBIDDEN");
  await expect(decide("photo-owner", id)).rejects.toThrow("FORBIDDEN");
  await decide("photo-owner", id, "approve", true);
  const raw = await catalogue();
  expect(raw.trainers[0]).toMatchObject({
    profile_image_url: `/api/academy/photos/${id}`,
  });
  expect(JSON.stringify(raw)).not.toContain("PRIVATE");
  expect(JSON.stringify(raw)).not.toContain("blob_path");
  const data = publicAcademyProjection(
    raw as {
      courses: Record<string, unknown>[];
      trainers: Record<string, unknown>[];
    },
    true,
  );
  expect(data.trainers[0].profile_image_url).toBe(`/api/academy/photos/${id}`);
  await expect(
    call(
      "photo-stranger",
      "SELECT beauty.academy_profile_photo_list($1,false)",
      [trainer],
    ),
  ).rejects.toThrow("FORBIDDEN");
  await decide("photo-trainer", id, "withdraw");
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        id,
      ])
    ).rows[0].data,
  ).toBeNull();
});
it("replaces singleton media without deleting history and removes suspended providers", async () => {
  const first = crypto.randomUUID(),
    second = crypto.randomUUID(),
    portfolio = crypto.randomUUID();
  for (const id of [first, second]) {
    await submit("photo-trainer", profilePayload(id, "cover"));
    await decide("photo-owner", id, "approve", true);
  }
  await submit("photo-trainer", profilePayload(portfolio, "portfolio"));
  await decide("photo-owner", portfolio, "approve", true);
  expect((await catalogue()).trainers[0]).toMatchObject({
    cover_image_url: `/api/academy/photos/${second}`,
    portfolio: [{ type: "image", url: `/api/academy/photos/${portfolio}` }],
  });
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        first,
      ])
    ).rows[0].data,
  ).toBeNull();
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.academy_audit WHERE target=$1 AND action='photo:replaced'",
        [first],
      )
    ).rows,
  ).toHaveLength(1);
  await db.query(
    "UPDATE beauty.academy_trainers SET status='suspended' WHERE user_id=$1",
    [trainer],
  );
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        second,
      ])
    ).rows[0].data,
  ).toBeNull();
});
it("rejects arbitrary remote profile URLs and videos in the public projection", () => {
  const data = publicAcademyProjection(
    {
      trainers: [
        {
          status: "verified",
          user_id: trainer,
          profile_image_url: "https://unreviewed.test/image",
          portfolio: [{ type: "video", url: "https://unreviewed.test/video" }],
        },
      ],
    },
    true,
  );
  expect(data.trainers[0].profile_image_url).toBeNull();
  expect(data.trainers[0].portfolio).toEqual([]);
});
