import { afterAll, beforeAll, it, expect } from "vitest";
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
it("requires an attended completed booking owned by this learner, including on the SQL boundary", async () => {
  await expect(write("other", review)).rejects.toThrow("FORBIDDEN");
  await expect(write("trainer", review)).rejects.toThrow("FORBIDDEN");
  await expect(
    write("learner", { ...review, booking_id: pending }),
  ).rejects.toThrow("FORBIDDEN");
  await write("learner", review);
  await write("learner", {
    ...review,
    body: "Updated: clear and useful practical teaching.",
  });
  expect(
    (await as("learner", "SELECT beauty.my_academy_reviews() AS data")).rows[0]
      .data,
  ).toMatchObject([
    { booking_id: booking, rating: 5, teaching_rating: 5, value_rating: 4 },
  ]);
  expect(
    (await as("other", "SELECT beauty.my_academy_reviews() AS data")).rows[0]
      .data,
  ).toEqual([]);
});
it("publishes verified learner feedback on the provider’s current catalogue without identities, and records a trainer response", async () => {
  await write("trainer", {
    action: "respondReview",
    booking_id: booking,
    body: "Thank you for your feedback.",
  });
  const data = (
    await as("", "SELECT beauty.academy_public_catalogue(false) AS data")
  ).rows[0].data as { reviews: unknown[] };
  expect(data.reviews).toMatchObject([
    {
      course_id: previous,
      trainer_id: trainer,
      course_title: "Practical teaching",
      rating: 5,
      response_body: "Thank you for your feedback.",
    },
  ]);
  expect(JSON.stringify(data)).not.toContain(learner);
  expect(JSON.stringify(data)).not.toContain(booking);
  expect(JSON.stringify(data)).not.toContain("@example.test");
});
it("requires Owner MFA plus explanation to hide feedback, preserves the learner record and audit", async () => {
  const action = {
    action: "moderateReview",
    booking_id: booking,
    status: "hidden",
    reason: "Contains identifying information; reviewed privately",
  };
  await expect(write("owner", action)).rejects.toThrow("FORBIDDEN");
  await expect(write("other", action, true)).rejects.toThrow("FORBIDDEN");
  await expect(write("owner", { ...action, reason: "" }, true)).rejects.toThrow(
    "INVALID_REQUEST",
  );
  await write("owner", action, true);
  expect(
    (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
      .rows[0].data,
  ).toMatchObject({ reviews: [] });
  await write("learner", { ...review, body: "Edited while hidden." });
  expect(
    (await as("", "SELECT beauty.academy_public_catalogue(false) AS data"))
      .rows[0].data,
  ).toMatchObject({ reviews: [] });
  expect(
    (await as("learner", "SELECT beauty.my_academy_reviews() AS data")).rows[0]
      .data,
  ).toMatchObject([{ moderation_status: "hidden" }]);
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.academy_audit WHERE action='moderateReview' AND target=$1",
        [booking],
      )
    ).rows,
  ).toHaveLength(1);
});
