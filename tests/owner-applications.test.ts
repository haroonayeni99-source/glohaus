import { beforeAll, afterAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import {
  applicationStatus,
  isApplication,
  matchesApplication,
  decisionInput,
} from "@/modules/applications/domain";
import type { SupportRequest } from "@/modules/support/domain";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  other = crypto.randomUUID();
let id: string;
async function decide(who: string, decision: string, revision: number) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified','true',true)",
      [who],
    );
    return tx.query(
      "SELECT beauty.owner_decide_application($1,$2,'Reviewed supplied evidence',$3)",
      [id, decision, revision],
    );
  });
}
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,'other','other@example.test','Other')",
    [owner, other],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",
    [owner],
  );
  id = (
    await db.query<{ id: string }>(
      "INSERT INTO beauty.support_requests(name,email,topic,reference,message,rate_key) VALUES('Example studio','qa@example.test','Professional account','Academy application: independent trainer','Demonstrations and course safety evidence',repeat('a',64)) RETURNING id",
    )
  ).rows[0].id;
});
afterAll(() => db.close());
it("retains applications and supports explicit decisions, stale-write denial and append-only audit", async () => {
  await expect(decide("other", "approved", 0)).rejects.toThrow("FORBIDDEN");
  await decide("owner", "approved", 0);
  await expect(decide("owner", "declined", 0)).rejects.toThrow(
    "REVISION_CONFLICT",
  );
  await decide("owner", "suspended", 1);
  await decide("owner", "revoked", 2);
  expect(
    (
      await db.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM beauty.application_decisions WHERE application_id=$1",
        [id],
      )
    ).rows[0].count,
  ).toBe(3);
  await expect(
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE beauty_app");
      await tx.exec("SELECT * FROM beauty.application_decisions");
    }),
  ).rejects.toThrow();
});
it("does not reinterpret old comments or closed tickets as approval", () => {
  const row = {
    id,
    name: "Example studio",
    email: "qa@example.test",
    reference: "Academy application: independent trainer",
    status: "resolved",
  } as SupportRequest;
  expect(isApplication(row)).toBe(true);
  expect(applicationStatus(row)).toBe("pending");
  for (const q of ["example", "QA@", "independent", id])
    expect(matchesApplication(row, q)).toBe(true);
  expect(
    decisionInput.safeParse({
      id,
      decision: "approved",
      revision: 0,
      reason: "Checked evidence",
    }).success,
  ).toBe(true);
});

it("queues exactly one applicant notice per successful decision and keeps every application searchable", async () => {
  expect(
    (
      await db.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM beauty.support_email_jobs WHERE request_id=$1 AND kind='applicant_decision'",
        [id],
      )
    ).rows[0].count,
  ).toBe(3);
  const jobs = (
    await db.query<{ id: string }>(
      "SELECT id FROM beauty.support_email_jobs WHERE request_id=$1 AND kind='applicant_decision'",
      [id],
    )
  ).rows;
  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_payment_worker");
    const data = (
      await tx.query<{ data: { email: string; decision: string } }>(
        "SELECT beauty.application_notification($1) AS data",
        [jobs[0].id],
      )
    ).rows[0].data;
    expect(data.email).toBe("qa@example.test");
  });
  await db.query(
    "INSERT INTO beauty.support_requests(name,email,topic,reference,message,rate_key) SELECT 'Older application '||n,'fixture@example.test','Professional account','Academy application: independent trainer','Supporting experience and course evidence',repeat('b',64) FROM generate_series(1,105) n",
  );
  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id','owner',true),set_config('app.admin_verified','true',true)",
    );
    expect(
      (
        await tx.query<{ data: unknown[] }>(
          "SELECT beauty.owner_application_requests() AS data",
        )
      ).rows[0].data,
    ).toHaveLength(106);
  });
  await expect(
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE beauty_app");
      await tx.query("SELECT beauty.application_notification($1)", [
        jobs[0].id,
      ]);
    }),
  ).rejects.toThrow();
});
it("does not require an Owner internal note but requires actionable information requests", () => {
  const input = { id, decision: "approved", revision: 0 };
  expect(decisionInput.parse(input).reason).toBe("Owner decision recorded");
  expect(
    decisionInput.safeParse({ ...input, decision: "awaiting_information" })
      .success,
  ).toBe(false);
});
