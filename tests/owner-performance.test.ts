import { afterAll, beforeAll, it, expect } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";
import type { PerformanceReport } from "@/modules/owner-performance/repository";
const db = await createTestDatabase(),
  owner = crypto.randomUUID(),
  admin = crypto.randomUUID(),
  request = crypto.randomUUID(),
  source = crypto.randomUUID(),
  refund = crypto.randomUUID();
async function as(
  who: string,
  sql: string,
  params: unknown[] = [],
  mfa = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [who, String(mfa)],
    );
    return tx.query<{ data: PerformanceReport }>(sql, params);
  });
}
const filters = { from: "2026-12-01T00:00:00Z", to: "2026-12-31T23:59:59Z" };
const report = () =>
  as("owner", "SELECT beauty.owner_admin_performance($1) AS data", [
    JSON.stringify(filters),
  ]).then((r) => r.rows[0].data);
beforeAll(async () => {
  await applyTestMigrations(db);
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,'owner','owner@example.test','Owner'),($2,'admin','admin@example.test','Reviewer')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner'),($2,'admin')",
    [owner, admin],
  );
  await db.query(
    "INSERT INTO beauty.support_requests(id,name,email,topic,reference,message,rate_key,created_at,response_due_at) VALUES($1,'Applicant','applicant@example.test','Professional account','Academy application: independent trainer','Private application evidence supplied',repeat('a',64),'2026-12-20T10:00:00Z','2026-12-20T11:00:00Z')",
    [request],
  );
  await db.query(
    "INSERT INTO beauty.support_request_events(request_id,actor_id,status,body,public,created_at) VALUES($1,$2,'under_review','Public information requested',true,'2026-12-20T12:00:00Z'),($1,$2,'resolved','Review completed with an explanation',true,'2026-12-20T14:00:00Z')",
    [request, admin],
  );
  await db.query(
    "INSERT INTO beauty.admin_audit_logs(actor_reference,actor_user_id,actor_role,action,target_user_id,reason,created_at) SELECT 'fixture',$1,'admin','fixture.work',$2,'Reviewed recorded fixture evidence','2026-12-20T13:00:00Z'::timestamptz FROM generate_series(1,130)",
    [admin, owner],
  );
  await db.query(
    "INSERT INTO beauty.refund_authority_sources(id,kind,original_id,captured_pence,provider_recoverable_pence) VALUES($1,'booking',$2,10000,0)",
    [source, crypto.randomUUID()],
  );
  await db.query(
    "INSERT INTO beauty.refund_authority_reservations(request_id,source_id,actor_id,owner_override,amount_pence,authorised_at) VALUES($1,$2,$3,false,4000,'2026-12-20T14:00:00Z')",
    [refund, source, admin],
  );
});
afterAll(() => db.close());
it("aggregates beyond paged history and measures elapsed responses from recorded facts", async () => {
  const data = await report();
  expect(data.workers.find((w) => w.id === admin)).toMatchObject({
    recorded_events: 133,
    first_replies: 1,
    mean_first_reply_seconds: 7200,
    first_replies_after_due: 1,
    cases_resolved: 1,
    authorised_refund_pence: 4000,
    mean_application_response_seconds: null,
  });
  expect(data.execution).toMatchObject({
    observed_succeeded: 0,
    observed_succeeded_pence: 0,
  });
  expect(data.limitations.join(" ")).toMatch(/not active handling time/);
});
it("separates authorisation and execution, deduplicating success totals without deleting transitions", async () => {
  await db.query(
    "INSERT INTO beauty.refund_execution_audit(source,decision_id,status,amount_pence,observed_at) VALUES('service',$1,'succeeded',3000,'2026-12-20T15:00:00Z'),('service',$1,'succeeded',3000,'2026-12-20T16:00:00Z')",
    [refund],
  );
  expect((await report()).execution).toMatchObject({
    observed_succeeded: 1,
    observed_succeeded_pence: 3000,
  });
  const rows = await as(
    "owner",
    "SELECT beauty.owner_activity_page($1) AS data",
    [JSON.stringify({ ...filters, action: "refund.succeeded" })],
  );
  expect(
    (rows.rows[0].data as unknown as { items: unknown[] }).items,
  ).toHaveLength(2);
});
it("requires Owner MFA, validates ranges and denies direct audit writes", async () => {
  await expect(
    as("admin", "SELECT beauty.owner_admin_performance($1)", [
      JSON.stringify(filters),
    ]),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as(
      "owner",
      "SELECT beauty.owner_admin_performance($1)",
      [JSON.stringify(filters)],
      false,
    ),
  ).rejects.toThrow("FORBIDDEN");
  await expect(
    as("owner", "SELECT beauty.owner_admin_performance($1)", [
      JSON.stringify({ from: filters.to, to: filters.from }),
    ]),
  ).rejects.toThrow("INVALID_REQUEST");
  await expect(
    as("owner", "DELETE FROM beauty.refund_execution_audit"),
  ).rejects.toThrow();
});
