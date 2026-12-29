import { afterAll, beforeAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import {
  submitPlatformApplication,
  myApplications,
} from "@/modules/applications/intake";
import {
  isApplication,
  applicationStatus,
} from "@/modules/applications/domain";
import type { SqlClient } from "@/modules/accounts/repository";
import type { Account } from "@/modules/accounts/domain";
import type { SupportRequest } from "@/modules/support/domain";
const db = await createTestDatabase();
const owner = crypto.randomUUID(),
  person = crypto.randomUUID(),
  other = crypto.randomUUID(),
  profile = crypto.randomUUID(),
  otherProfile = crypto.randomUUID();
let professionalApplication: string, partnerApplication: string;
const account = {
  id: person,
  authId: "person",
  email: "person@example.test",
  professionalId: profile,
  displayName: "Professional",
  status: "active",
  roles: ["professional"],
} as Account;
async function as<T = unknown>(
  who: string,
  work: (tx: SqlClient) => Promise<T>,
  mfa = false,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return work(tx);
  });
}
const details = {
  kind: "professional",
  name: "Professional studio",
  subjects: "Beauty services",
  experience: "Relevant professional experience and supervised practice.",
  qualifications: "",
  portfolio: "Private demonstration and portfolio references",
  safety: "Hygiene, safe tools and applicable insurance references",
  documents: "Private evidence references supplied for review",
  instructors: "",
  accurate: true,
};
const decide = (id: string, state: string, revision: number) =>
  as(
    "owner",
    (tx) =>
      tx.query(
        "SELECT beauty.owner_decide_application($1,$2,'Reviewed applicant evidence and safety requirements',$3)",
        [id, state, revision],
      ),
    true,
  );
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,'person','person@example.test','Professional'),($3,'other','other@example.test','Other')",
    [owner, person, other],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'professional'),($3,'professional')",
    [owner, person, other],
  );
  await db.query(
    "INSERT INTO beauty.professional_profiles(id,user_id) VALUES($1,$2),($3,$4)",
    [profile, person, otherProfile, other],
  );
});
afterAll(() => db.close());
it("provides an applicant-led professional review without manufacturing KYC, payment readiness or trainer access", async () => {
  professionalApplication = await as("person", (tx) =>
    submitPlatformApplication(tx, account, details, "a".repeat(64)),
  );
  expect(
    isApplication({
      reference: "Professional application: verification",
    } as SupportRequest),
  ).toBe(true);
  await expect(
    as("person", (tx) =>
      submitPlatformApplication(tx, account, details, "b".repeat(64)),
    ),
  ).rejects.toMatchObject({ status: 409 });
  await decide(professionalApplication, "approved", 0);
  const trust = (
    await db.query<{
      professional_verified: boolean;
      identity_verified: boolean;
      business_verified: boolean;
      verification_status: string;
    }>(
      "SELECT professional_verified,identity_verified,business_verified,verification_status FROM beauty.professional_trust_status WHERE professional_id=$1",
      [profile],
    )
  ).rows[0];
  expect(trust).toMatchObject({
    professional_verified: true,
    identity_verified: false,
    business_verified: false,
    verification_status: "unverified",
  });
  expect(
    (
      await db.query(
        "SELECT user_id FROM beauty.academy_trainers WHERE user_id=$1",
        [person],
      )
    ).rows,
  ).toHaveLength(0);
  const state = await as("person", (tx) =>
    tx.query<{ data: unknown }>(
      "SELECT beauty.professional_access_state($1) AS data",
      [profile],
    ),
  );
  expect(state.rows[0].data).toMatchObject({
    verified: false,
    paymentReady: false,
  });
  expect(await as("other", myApplications)).toEqual([]);
  expect(JSON.stringify(await as("person", myApplications))).not.toMatch(
    /access_hash|rate_key|@example.test/,
  );
});
it("supports cross-device information replies and evidence with strict account ownership and sends the case back to pending review", async () => {
  await decide(professionalApplication, "awaiting_information", 1);
  await expect(
    as("other", (tx) =>
      tx.query(
        "SELECT beauty.reply_my_application($1,'Additional experience and supporting evidence')",
        [professionalApplication],
      ),
    ),
  ).rejects.toThrow("FORBIDDEN");
  await as("person", (tx) =>
    tx.query(
      "SELECT beauty.reply_my_application($1,'Additional experience and supporting evidence')",
      [professionalApplication],
    ),
  );
  const cases = await as("person", myApplications);
  expect(cases[0]).toMatchObject({
    applicationDecision: {
      decision: "awaiting_information",
      current_state: "pending",
    },
  });
  const evidence = (
    await as("person", (tx) =>
      tx.query<{ id: string }>(
        "SELECT beauty.attach_my_application_evidence($1,'support-evidence/private-reference.webp','Competency demonstration') AS id",
        [professionalApplication],
      ),
    )
  ).rows[0].id;
  await expect(
    as("other", (tx) =>
      tx.query("SELECT beauty.my_application_evidence_path($1,$2)", [
        professionalApplication,
        evidence,
      ]),
    ),
  ).rejects.toThrow("FORBIDDEN");
  expect(
    (
      await as("person", (tx) =>
        tx.query<{ path: string }>(
          "SELECT beauty.my_application_evidence_path($1,$2) AS path",
          [professionalApplication, evidence],
        ),
      )
    ).rows[0].path,
  ).toBe("support-evidence/private-reference.webp");
  const inbox = (
    await as(
      "owner",
      (tx) =>
        tx.query<{ data: SupportRequest[] }>(
          "SELECT beauty.owner_application_requests() AS data",
        ),
      true,
    )
  ).rows[0].data;
  expect(
    applicationStatus(
      inbox.find((r) => r.id === professionalApplication)!,
      {
        application_id: professionalApplication,
        decision: "awaiting_information",
        reason: "Evidence requested",
        reviewer: "Owner",
        decided_at: cases[0].applicationDecision!.decided_at,
        revision: 2,
      },
    ),
  ).toBe("pending");
  await decide(professionalApplication, "approved", 2);
  expect(
    (
      await db.query(
        "SELECT id FROM beauty.support_email_jobs WHERE request_id=$1 AND kind='applicant_decision'",
        [professionalApplication],
      )
    ).rows,
  ).toHaveLength(3);
});
it("keeps partnership approval independent from professional verification and accepts no commercial terms", async () => {
  partnerApplication = await as("person", (tx) =>
    submitPlatformApplication(
      tx,
      account,
      {
        ...details,
        kind: "partnership",
        instructors: "Named instructors with teaching demonstrations",
      },
      "c".repeat(64),
    ),
  );
  await decide(partnerApplication, "approved", 0);
  expect(
    (
      await db.query<{
        kind: string;
        status: string;
        agreement: null;
        accepted_at: null;
      }>(
        "SELECT kind,status,agreement,accepted_at FROM beauty.academy_trainers WHERE user_id=$1",
        [person],
      )
    ).rows[0],
  ).toEqual({
    kind: "partner",
    status: "verified",
    agreement: null,
    accepted_at: null,
  });
  await decide(professionalApplication, "revoked", 3);
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.academy_trainers WHERE user_id=$1",
        [person],
      )
    ).rows[0].status,
  ).toBe("verified");
  expect(
    (
      await db.query<{ professional_verified: boolean }>(
        "SELECT professional_verified FROM beauty.professional_trust_status WHERE professional_id=$1",
        [profile],
      )
    ).rows[0].professional_verified,
  ).toBe(false);
  await decide(partnerApplication, "suspended", 1);
  expect(
    (
      await db.query<{ status: string }>(
        "SELECT status FROM beauty.academy_trainers WHERE user_id=$1",
        [person],
      )
    ).rows[0].status,
  ).toBe("suspended");
  await expect(
    as("person", (tx) => tx.query("SELECT * FROM beauty.application_accounts")),
  ).rejects.toThrow();
});
