import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { publicAcademyProjection } from "@/modules/academy/public-projection";
import {
  academyVideoSubmission,
  academyVideoPath,
} from "@/modules/academy/videos";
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

const id = crypto.randomUUID();
const metadata = {
  id,
  trainerId: trainer,
  altText: "Teaching demonstration",
  identifiablePeople: 1,
  consentReferences: ["PRIVATE permission for portfolio video and audio"],
  consentConfirmed: true,
  certificateDetailsHidden: true,
};
const payload = {
  ...metadata,
  blobPath: `academy/videos/${trainer}/${id}.mp4`,
  mimeType: "video/mp4",
};
it("validates consent and internal video paths", () => {
  expect(academyVideoSubmission.safeParse(metadata).success).toBe(true);
  expect(
    academyVideoSubmission.safeParse({ ...metadata, consentReferences: [] })
      .success,
  ).toBe(false);
  expect(academyVideoPath(payload.blobPath, "video/mp4")).toBe(true);
  expect(academyVideoPath(payload.blobPath, "text/html")).toBe(false);
  expect(academyVideoPath(payload.blobPath + ".html", "video/mp4")).toBe(false);
});
it("keeps uploaded video private until independent review and makes callback replay idempotent", async () => {
  const register = (who: string, p: unknown = payload) =>
    call(who, "SELECT beauty.academy_video_register($1) AS data", [
      JSON.stringify(p),
    ]);
  await expect(register("photo-stranger")).rejects.toThrow("FORBIDDEN");
  await expect(
    register("photo-trainer", { ...payload, certificateDetailsHidden: false }),
  ).rejects.toThrow("INVALID_REQUEST");
  await register("photo-trainer");
  await register("photo-trainer");
  expect(
    (await db.query("SELECT id FROM beauty.academy_photos WHERE id=$1", [id]))
      .rows,
  ).toHaveLength(1);
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        id,
      ])
    ).rows[0].data,
  ).toBeNull();
  const decision = JSON.stringify({
    id,
    action: "approve",
    checks: true,
    reason: "Reviewed all video content, permissions and audio rights",
  });
  await expect(
    call("photo-owner", "SELECT beauty.academy_photo_decision($1,true)", [
      decision,
    ]),
  ).rejects.toThrow("FORBIDDEN");
  await call(
    "photo-owner",
    "SELECT beauty.academy_photo_decision($1,true)",
    [decision],
    true,
  );
  const raw = await catalogue();
  const data = publicAcademyProjection(
    raw as {
      courses: Record<string, unknown>[];
      trainers: Record<string, unknown>[];
    },
    true,
  );
  expect(data.trainers[0].portfolio).toMatchObject([
    { type: "video", url: `/api/academy/photos/${id}` },
  ]);
  expect(JSON.stringify(raw)).not.toContain("PRIVATE permission");
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        id,
      ])
    ).rows[0].data,
  ).toMatchObject({ mime_type: "video/mp4" });
  await call(
    "photo-trainer",
    "SELECT beauty.academy_photo_decision($1,false)",
    [
      JSON.stringify({
        id,
        action: "withdraw",
        reason: "Permission for public video has been withdrawn",
      }),
    ],
  );
  expect(
    (
      await call("", "SELECT beauty.academy_public_photo($1,false) AS data", [
        id,
      ])
    ).rows[0].data,
  ).toBeNull();
});
