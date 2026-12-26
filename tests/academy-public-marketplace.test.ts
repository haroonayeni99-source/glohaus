import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { academyAction } from "@/modules/academy/contract";
import { courseMatches } from "@/modules/academy/marketplace";
import type { Course } from "@/components/academy/shared";
const db = await createTestDatabase();
const trainer = "00000000-0000-4000-8000-000000000081",
  stranger = "00000000-0000-4000-8000-000000000082";
const id = "00000000-0000-4000-8000-000000000083";
async function catalogue(partners = false) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    return (
      await tx.query<{
        data: { courses: Course[]; trainers: Record<string, unknown>[] };
      }>("SELECT beauty.academy_public_catalogue($1) AS data", [partners])
    ).rows[0].data;
  });
}
async function customise(who: string, patch = {}) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query("SELECT set_config('app.auth_id',$1,true)", [who]);
    return tx.query("SELECT beauty.academy_manage($1,false,false)", [
      JSON.stringify({
        action: "customise",
        name: "Academy studio",
        description: "Small group classes",
        biography: "Beauty educator",
        profile_image_url: "https://media.example.test/profile.webp",
        cover_image_url: null,
        portfolio: [
          {
            type: "video",
            url: "https://media.example.test/demo.mp4",
            caption: "Technique demonstration",
          },
        ],
        ...patch,
      }),
    ]);
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'market-trainer','trainer@example.test','Trainer'),($2,'market-stranger','stranger@example.test','Stranger')",
    [trainer, stranger],
  );
  await db.query(
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Studio','PRIVATE identity reference','verified',now()+interval '60 days','academy-draft-1')",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Makeup masterclass','Practical makeup teaching','Makeup artistry','attendance',now()+interval '2 days',now()+interval '2 days 2 hours','London',5,15000,'published')",
    [id, trainer],
  );
});
afterAll(() => db.close());
it("offers signed-out discovery through an explicit projection with no private records or evidence", async () => {
  const data = await catalogue();
  expect(data.courses).toHaveLength(1);
  expect(data.trainers).toHaveLength(1);
  const text = JSON.stringify(data);
  for (const key of [
    "evidence",
    "share_code",
    "auth_id",
    "email",
    "bookings",
    "cases",
    "accepted_at",
    "PRIVATE",
  ])
    expect(text).not.toContain(key);
  expect(data.courses[0].available).toBe(5);
});
it("lets only currently approved participants customise their own presentation without changing verification", async () => {
  await expect(customise("market-stranger")).rejects.toThrow("FORBIDDEN");
  await customise("market-trainer");
  const t = (await catalogue()).trainers[0];
  expect(t.name).toBe("Academy studio");
  expect(t.status).toBe("verified");
  expect(t.portfolio).toBeUndefined();
  const privatePortfolio = (
    await db.query<{ portfolio: unknown }>(
      "SELECT portfolio FROM beauty.academy_trainers WHERE user_id=$1",
      [trainer],
    )
  ).rows[0].portfolio;
  expect(privatePortfolio).toEqual([
    {
      type: "video",
      url: "https://media.example.test/demo.mp4",
      caption: "Technique demonstration",
    },
  ]);
  await expect(
    customise("market-trainer", { profile_image_url: "javascript:alert(1)" }),
  ).rejects.toThrow();
  await expect(
    customise("market-trainer", {
      portfolio: [
        { type: "video", url: "https://user:password@evil.test/video.mp4" },
      ],
    }),
  ).rejects.toThrow("INVALID_REQUEST");
});
it("withdraws suspended, expired, unapproved and draft listings from public discovery", async () => {
  await db.query(
    "UPDATE beauty.academy_trainers SET status='suspended' WHERE user_id=$1",
    [trainer],
  );
  expect((await catalogue()).courses).toHaveLength(0);
  await db.query(
    "UPDATE beauty.academy_trainers SET status='verified',verified_until=now()-interval '1 day' WHERE user_id=$1",
    [trainer],
  );
  expect((await catalogue()).trainers).toHaveLength(0);
  await expect(customise("market-trainer")).rejects.toThrow("FORBIDDEN");
  await db.query(
    "UPDATE beauty.academy_trainers SET verified_until=now()+interval '60 days' WHERE user_id=$1",
    [trainer],
  );
  await db.query(
    "UPDATE beauty.academy_courses SET status='draft' WHERE id=$1",
    [id],
  );
  expect((await catalogue()).courses).toHaveLength(0);
  await db.query(
    "UPDATE beauty.academy_courses SET status='published',format='online',venue='https://PRIVATE-meeting.example.test' WHERE id=$1",
    [id],
  );
  expect((await catalogue()).courses[0].venue).toBe("Online");
});
it("preserves function-only access and rejects unverified partner instructors", async () => {
  await expect(
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE beauty_app");
      await tx.query("SELECT * FROM beauty.academy_trainers");
    }),
  ).rejects.toThrow();
  await db.query(
    "UPDATE beauty.academy_trainers SET kind='partner' WHERE user_id=$1",
    [trainer],
  );
  expect((await catalogue(false)).courses).toHaveLength(0);
  expect((await catalogue(true)).courses).toHaveLength(0);
});
it("validates secure presentation inputs and searches every programme session in UK time", () => {
  expect(
    academyAction.safeParse({
      action: "customise",
      name: "My academy",
      description: "",
      biography: "",
      profile_image_url: "https://media.test/a.webp",
      cover_image_url: null,
      portfolio: [],
    }).success,
  ).toBe(true);
  expect(
    academyAction.safeParse({
      action: "customise",
      name: "My academy",
      description: "",
      biography: "",
      profile_image_url: "http://media.test/a.webp",
      cover_image_url: null,
      portfolio: [],
    }).success,
  ).toBe(false);
  const course = {
    status: "published",
    title: "Braiding",
    description: "Learn sectioning",
    trainer_name: "Educator",
    venue: "London",
    category: "Braiding",
    format: "blended",
    sessions: [{ starts_at: "2027-06-02T23:30:00Z" }],
  } as Course;
  const filters = {
    query: "sectioning",
    location: "London",
    date: "2027-06-03",
    category: "Braiding",
    format: "blended",
    level: "",
  };
  expect(courseMatches(course, filters)).toBe(true);
  expect(courseMatches(course, { ...filters, date: "2027-06-02" })).toBe(false);
  expect(courseMatches(course, { ...filters, location: "Bristol" })).toBe(
    false,
  );
});
it("only exposes independently verified qualification labels and participating professional courses", async () => {
  await db.query(
    "UPDATE beauty.academy_trainers SET kind='trainer' WHERE user_id=$1",
    [trainer],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [stranger],
  );
  const verify = {
    action: "verify",
    id: trainer,
    status: "verified",
    verified_until: new Date(Date.now() + 60 * 86400000).toISOString(),
    checks: true,
    reason: "Credentials independently checked",
    verified_qualifications: "Verified awarding-body certificate",
  };
  const run = (who: string, mfa: boolean) =>
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE beauty_app");
      await tx.query(
        "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
        [who, String(mfa)],
      );
      return tx.query("SELECT beauty.academy_manage($1,false,false)", [
        JSON.stringify(academyAction.parse(verify)),
      ]);
    });
  await expect(run("market-trainer", true)).rejects.toThrow("FORBIDDEN");
  await expect(run("market-stranger", false)).rejects.toThrow("FORBIDDEN");
  await run("market-stranger", true);
  expect((await catalogue()).trainers[0].verified_qualifications).toBe(
    "Verified awarding-body certificate",
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(user_id) VALUES($1),($2)",
    [trainer, stranger],
  );
  const profiles = (
    await db.query<{ id: string; user_id: string }>(
      "SELECT id,user_id FROM beauty.professional_profiles WHERE user_id IN ($1,$2)",
      [trainer, stranger],
    )
  ).rows;
  const load = (id: string) =>
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE beauty_app");
      return (
        await tx.query<{ courses: Course[] }>(
          "SELECT beauty.professional_academy_courses($1,false) AS courses",
          [id],
        )
      ).rows[0].courses;
    });
  expect(await load(profiles.find((p) => p.user_id === stranger)!.id)).toEqual(
    [],
  );
  expect(await load(profiles.find((p) => p.user_id === trainer)!.id)).toEqual(
    [],
  );
  await db.query(
    "UPDATE beauty.professional_profiles SET publication_status='published',slug='market-trainer',business_name='Academy studio',city='London',bio='Practical beauty training for adult learners.' WHERE user_id=$1",
    [trainer],
  );
  expect(
    await load(profiles.find((p) => p.user_id === trainer)!.id),
  ).toHaveLength(1);
});
