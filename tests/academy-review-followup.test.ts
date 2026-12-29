import { afterAll, beforeAll, it, expect } from "vitest";
import { reviewSummary, academyReviewAction } from "@/modules/academy/reviews";
import { publicAcademyProjection } from "@/modules/academy/public-projection";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase();
const trainer = crypto.randomUUID(),
  learner = crypto.randomUUID(),
  other = crypto.randomUUID(),
  owner = crypto.randomUUID();
const previous = crypto.randomUUID(),
  future = crypto.randomUUID(),
  booking = crypto.randomUUID(),
  pending = crypto.randomUUID();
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
const write = (who: string, body: unknown, mfa = false) =>
  as(
    who,
    "SELECT beauty.academy_review_action($1)",
    [JSON.stringify(body)],
    mfa,
  );
const review = {
  action: "review",
  booking_id: booking,
  rating: 5,
  body: "Clear teaching and supervised practice.",
  teaching_rating: 5,
  value_rating: 4,
};
beforeAll(async () => {
  await applyTestMigrations(db);
  for (const [id, name] of [
    [trainer, "trainer"],
    [learner, "learner"],
    [other, "other"],
    [owner, "owner"],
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
    "INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,agreement) VALUES($1,'trainer','Educator','Experience and safety evidence','verified',NULL)",
    [trainer],
  );
  for (const [id, start, end] of [
    [previous, "-3 days", "-2 days"],
    [future, "3 days", "4 days"],
  ])
    await db.query(
      "INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Practical teaching','Safe practical teaching','Braiding','attendance',now()+$3::interval,now()+$4::interval,'London',5,10000,'published')",
      [id, trainer, start, end],
    );
  await db.query(
    "INSERT INTO beauty.academy_bookings(id,course_id,trainer_id,learner_id,status,payment_option,source,attendance,agreement) VALUES($1,$2,$3,$4,'completed','full','platform','attended','academy-draft-1'),($5,$6,$3,$4,'confirmed','full','platform',NULL,'academy-draft-1')",
    [booking, previous, trainer, learner, pending, future],
  );
});
afterAll(() => db.close());

it("uses separate rating denominators and never converts missing optional ratings into zero", () => {
  expect(
    reviewSummary([
      { rating: 5, teaching_rating: 4, value_rating: null },
      { rating: 3, teaching_rating: null, value_rating: 2 },
    ]),
  ).toEqual({
    overall: { count: 2, average: 4 },
    teaching: { count: 1, average: 4 },
    value: { count: 1, average: 2 },
  });
  expect(reviewSummary([]).overall.average).toBeNull();
  expect(
    academyReviewAction.safeParse({
      action: "reportReview",
      review_id: booking,
      reason: "too short",
    }).success,
  ).toBe(false);
  expect(
    academyReviewAction.safeParse({
      action: "reportReview",
      review_id: booking,
      reason: "This contains private identifying information.",
      reporter_id: owner,
    }).success,
  ).toBe(false);
});
it("exposes trainer response records only to the actual currently approved trainer", async () => {
  await write("learner", review);
  const records = (
    await as("trainer", "SELECT beauty.trainer_academy_reviews() AS data")
  ).rows[0].data;
  expect(records).toMatchObject([
    { booking_id: booking, title: "Practical teaching", rating: 5 },
  ]);
  expect(JSON.stringify(records)).not.toContain(learner);
  await expect(
    as("other", "SELECT beauty.trainer_academy_reviews() AS data"),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    write("other", {
      action: "respondReview",
      booking_id: booking,
      body: "Unrelated response",
    }),
  ).rejects.toThrow("FORBIDDEN");
});
it("creates an account-bound private support report with a distinct public reference and idempotent duplicate", async () => {
  const data = (
    await as("", "SELECT beauty.academy_public_catalogue(false) AS data")
  ).rows[0].data as { reviews: Record<string, unknown>[] };
  const id = data.reviews[0].id;
  expect(id).not.toBe(booking);
  expect(typeof id).toBe("string");
  const projection = publicAcademyProjection({
    courses: [{ status: "published", trainer_id: trainer }],
    reviews: [
      {
        ...data.reviews[0],
        booking_id: booking,
        learner_id: learner,
        email: "private@example.test",
      },
    ],
  });
  expect(projection.reviews[0].id).toBe(id);
  expect(JSON.stringify(projection.reviews)).not.toContain(booking);
  expect(JSON.stringify(projection.reviews)).not.toContain(learner);
  expect(JSON.stringify(projection.reviews)).not.toContain(
    "private@example.test",
  );
  const submit = () =>
    as("other", "SELECT beauty.report_academy_review($1,$2) AS data", [
      id,
      "This review appears to expose private personal information.",
    ]);
  const report = (await submit()).rows[0].data;
  expect((await submit()).rows[0].data).toBe(report);
  const row = (
    await db.query("SELECT * FROM beauty.support_requests WHERE id=$1", [
      report,
    ])
  ).rows[0];
  expect(row).toMatchObject({
    email: "other@example.test",
    name: "other",
    topic: "Complaint / appeal",
    reference: `Academy review ${id}`,
  });
  expect(
    (await db.query("SELECT * FROM beauty.academy_review_reports")).rows,
  ).toHaveLength(1);
  await expect(
    as("", "SELECT beauty.report_academy_review($1,$2)", [
      id,
      "A sufficiently detailed private report message.",
    ]),
  ).rejects.toThrow();
  await expect(
    as("other", "SELECT * FROM beauty.academy_review_reports"),
  ).rejects.toThrow("permission denied");
  await write(
    "owner",
    {
      action: "moderateReview",
      booking_id: booking,
      status: "hidden",
      reason: "Reviewed privacy complaint and removed identifying content",
    },
    true,
  );
  await expect(
    as("learner", "SELECT beauty.report_academy_review($1,$2)", [
      id,
      "A sufficiently detailed private report message.",
    ]),
  ).rejects.toThrow("FORBIDDEN");
  expect(
    (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
      .rows[0].data,
  ).toMatchObject({ reviews: [] });
});
