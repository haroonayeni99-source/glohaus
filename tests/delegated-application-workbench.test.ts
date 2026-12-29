import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
const db = await createTestDatabase(),
  owner = crypto.randomUUID(),
  admin = crypto.randomUUID();
let pro: string, trainer: string;
async function as(
  who: string,
  sql: string,
  values: unknown[] = [],
  mfa = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return tx.query<{ data: unknown }>(sql, values);
  });
}
const grant = (permissions: string[], revision: number) =>
  as("owner", "SELECT beauty.owner_set_admin_access($1,true,$2,$3)", [
    admin,
    permissions,
    revision,
  ]);
const decide = (
  id: string,
  decision: string,
  revision: number,
  reason = "Reviewed experience and applicable safety evidence",
) =>
  as("admin", "SELECT beauty.owner_decide_application($1,$2,$3,$4)", [
    id,
    decision,
    reason,
    revision,
  ]);
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,'admin','admin@example.test','Admin')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'admin')",
    [owner, admin],
  );
  for (const reference of [
    "Professional application: verification",
    "Academy application: independent trainer",
  ]) {
    const result = await db.query<{ id: string }>(
      "INSERT INTO beauty.support_requests(name,email,topic,reference,message,rate_key) VALUES('Applicant','applicant@example.test','Professional account',$1,'Experience, teaching demonstrations and safety evidence supplied',repeat('a',64)) RETURNING id",
      [reference],
    );
    if (reference.startsWith("Professional")) pro = result.rows[0].id;
    else trainer = result.rows[0].id;
  }
});
afterAll(() => db.close());
it("requires exact category authority, MFA and explanation", async () => {
  await expect(
    as("admin", "SELECT beauty.admin_application_overview()"),
  ).rejects.toThrow("FORBIDDEN");
  await grant(["applications.view"], 0);
  expect(
    (await as("admin", "SELECT beauty.admin_application_overview() AS data"))
      .rows[0].data,
  ).toMatchObject({
    permissions: ["applications.view"],
    requests: expect.any(Array),
  });
  await expect(decide(pro, "approved", 0)).rejects.toThrow("FORBIDDEN");
  await grant(["applications.view", "professionals.approve"], 1);
  await expect(
    decide(pro, "approved", 0, "Owner decision recorded"),
  ).rejects.toThrow("EXPLANATION_REQUIRED");
  await expect(
    as(
      "admin",
      "SELECT beauty.owner_decide_application($1,'approved','Reviewed applicant evidence and safety',0)",
      [pro],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  await decide(pro, "approved", 0);
  await expect(decide(trainer, "approved", 0)).rejects.toThrow("FORBIDDEN");
  expect(
    (
      await db.query<{ reviewer_role: string }>(
        "SELECT reviewer_role FROM beauty.application_decisions WHERE application_id=$1",
        [pro],
      )
    ).rows[0].reviewer_role,
  ).toBe("admin");
});
it("separates suspension, preserves notification and blocks stale decisions and Owner-only history", async () => {
  await expect(decide(pro, "suspended", 1)).rejects.toThrow("FORBIDDEN");
  await grant(
    ["applications.view", "professionals.suspend", "trainers.approve"],
    2,
  );
  await decide(pro, "suspended", 1);
  await decide(trainer, "approved", 0);
  await expect(decide(trainer, "declined", 0)).rejects.toThrow(
    "REVISION_CONFLICT",
  );
  await expect(
    as("admin", "SELECT beauty.owner_application_decisions()"),
  ).rejects.toThrow("FORBIDDEN");
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.support_email_jobs WHERE request_id=$1 AND kind='applicant_decision'",
        [trainer],
      )
    ).rows,
  ).toHaveLength(1);
});
it("hides private notes/documents without authority, protects self/Owner applications and honors revocation", async () => {
  await db.query(
    "INSERT INTO beauty.support_request_events(request_id,actor_id,status,body,public) VALUES($1,$2,'under_review','Owner confidential operational note',false)",
    [trainer, owner],
  );
  const data = (
    await as("admin", "SELECT beauty.admin_application_case($1) AS data", [
      trainer,
    ])
  ).rows[0].data;
  expect(JSON.stringify(data)).not.toContain("Owner confidential");
  expect(data).toMatchObject({ evidence: [] });
  for (const email of ["admin@example.test", "owner@example.test"]) {
    const r = (
      await db.query<{ id: string }>(
        "INSERT INTO beauty.support_requests(name,email,topic,reference,message,rate_key) VALUES('Protected applicant',$1,'Professional account','Academy application: independent trainer','Experience and safety evidence supplied',repeat('b',64)) RETURNING id",
        [email],
      )
    ).rows[0].id;
    await expect(decide(r, "approved", 0)).rejects.toThrow("FORBIDDEN");
  }
  await as(
    "owner",
    "SELECT beauty.owner_set_admin_access($1,false,ARRAY['applications.view'],3)",
    [admin],
  );
  await expect(
    as("admin", "SELECT beauty.admin_application_overview()"),
  ).rejects.toThrow("FORBIDDEN");
});
