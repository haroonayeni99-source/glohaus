import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import { academyAction, agreementVersion } from "@/modules/academy/contract";

const db = await createTestDatabase();
const agreement = agreementVersion;
const reason = "Reviewed supporting evidence";
const date = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString();
async function run(
  who: string,
  body?: unknown,
  owner = false,
  existing = false,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(owner)],
    );
    if (body)
      return (
        await tx.query<{ id: string }>(
          "SELECT beauty.academy_manage($1::jsonb,false,false) id",
          [JSON.stringify(academyAction.parse(body))],
        )
      ).rows[0].id;
    return (
      await tx.query<{
        data: {
          courses: { share_code: string }[];
          bookings: unknown[];
          trainers: unknown[];
        };
      }>("SELECT beauty.academy_overview($1,$2,false) data", [owner, existing])
    ).rows[0].data;
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.exec(
    "INSERT INTO beauty.users(auth_id,email,display_name) SELECT x,x||'@example.test',x FROM unnest(ARRAY['trainer','owner','learner','stranger']) x; INSERT INTO beauty.user_roles(user_id,role) SELECT id,'owner' FROM beauty.users WHERE auth_id='owner'",
  );
});
afterAll(async () => {
  await db.close();
});
it("rejects forged commission, actor, category and outdated terms", () => {
  const valid = {
    action: "book",
    id: crypto.randomUUID(),
    payment_option: "full",
    agreement,
  };
  expect(academyAction.safeParse(valid).success).toBe(true);
  for (const patch of [
    { source: "trainer" },
    { actor: "user" },
    { category: "needling" },
    { agreement: "old" },
  ])
    expect(academyAction.safeParse({ ...valid, ...patch }).success).toBe(false);
});
it("requires owner MFA and course review, protects identities and seat limits, supports servicing under pause", async () => {
  const apply = {
    action: "apply",
    kind: "trainer",
    name: "Test trainer",
    evidence: "Fixture evidence",
    agreement,
  };
  await expect(run("trainer", { ...apply, kind: "partner" })).rejects.toThrow(
    "FORBIDDEN",
  );
  const trainer = await run("trainer", apply);
  const verify = {
    action: "verify",
    id: trainer,
    status: "verified",
    verified_until: date(30),
    reason,
    checks: true,
  };
  await expect(run("owner", verify)).rejects.toThrow("FORBIDDEN");
  await expect(run("stranger", verify, true)).rejects.toThrow("FORBIDDEN");
  await run("owner", verify, true);
  const draft = {
    action: "save",
    title: "Introduction",
    description: "Beginner class",
    category: "Braiding",
    qualification: "attendance",
    accreditation: null,
    starts_at: date(5),
    ends_at: date(6),
    venue: "Practice studio",
    capacity: 1,
    price_pence: 10000,
    deposit_pence: 1500,
  };
  const id = await run("trainer", draft);
  expect(await run("learner")).toMatchObject({ trainers: [], courses: [] });
  const publish = { action: "publish", id, reason, checks: true, revision: 1 };
  await run("trainer", { ...draft, id });
  await expect(run("owner", publish, true)).rejects.toThrow(
    "INVALID_TRANSITION",
  );
  await run("owner", { ...publish, revision: 2 }, true);
  await expect(run("trainer", { ...draft, id })).rejects.toThrow("FORBIDDEN");
  expect(await run("learner")).toMatchObject({
    trainers: [],
    courses: [{ share_code: null, available: 1 }],
  });
  const dashboard = await run("trainer");
  if (typeof dashboard === "string") throw Error("missing dashboard");
  const book = {
    action: "book",
    id,
    payment_option: "deposit",
    agreement,
    share_code: dashboard.courses[0].share_code,
  };
  await expect(
    run("learner", { ...book, payment_option: "klarna" }),
  ).rejects.toThrow("INVALID_TRANSITION");
  const booking = await run("learner", book);
  await expect(run("stranger", book)).rejects.toThrow("INVALID_TRANSITION");
  expect(await run("stranger", undefined, false, true)).toMatchObject({
    courses: [],
    bookings: [],
  });
  expect(await run("learner", undefined, false, true)).toMatchObject({
    bookings: [{ source: "trainer", payment: { feePence: null } }],
  });
  expect(await run("trainer")).toMatchObject({
    bookings: [{ payment: { feePence: 1500 } }],
  });
  const cancel = { action: "cancel", id: booking, reason };
  await expect(run("stranger", cancel)).rejects.toThrow("FORBIDDEN");
  await run("learner", cancel);
  await run("stranger", { ...book, share_code: undefined });
  expect(await run("trainer")).toMatchObject({
    bookings: [{ payment: { feePence: 2500 } }, { status: "cancelled" }],
  });
  await run("trainer", { action: "cancelCourse", id, reason });
  expect(await run("stranger")).toMatchObject({
    bookings: [{ status: "cancelled" }],
  });
});
