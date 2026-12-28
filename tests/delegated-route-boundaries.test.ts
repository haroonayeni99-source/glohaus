import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
import { GET as workspace } from "@/app/api/v1/admin/workspace/route";
import { GET as application } from "@/app/api/v1/admin/applications/[id]/route";
import { POST as decide } from "@/app/api/v1/admin/applications/route";
import {
  GET as courses,
  POST as publish,
} from "@/app/api/v1/admin/courses/route";
import { POST as recognition } from "@/app/api/v1/academy/recognition/route";
import { POST as certificate } from "@/app/api/v1/academy/certificates/route";
import { GET as support } from "@/app/api/v1/support/[id]/route";
import { GET as evidence } from "@/app/api/v1/support/[id]/evidence/[fileId]/route";
import { PATCH as supportDecision } from "@/app/api/v1/admin/support/[id]/route";
import { POST as manage } from "@/app/api/v1/admin/manage/route";
const state = vi.hoisted(() => ({
  query: vi.fn(),
  blob: vi.fn(),
  denial: "" as "" | "MFA_REQUIRED" | "FORBIDDEN",
}));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (
    _: unknown,
    work: (db: object, account: object) => unknown,
  ) => {
    if (state.denial) throw new AccessError(state.denial, 403);
    return work({ query: state.query }, { roles: ["admin"] });
  },
}));
vi.mock("@vercel/blob", () => ({ get: state.blob }));
vi.mock("@/modules/release-control/server", () => ({
  releaseAvailable: async () => true,
}));
vi.mock("@/modules/notifications/schedule", () => ({
  scheduleNotificationDelivery: vi.fn(),
}));
const id = "11111111-1111-4111-8111-111111111111";
const reason = "Reviewed submitted supporting evidence";
const context = { params: Promise.resolve({ id, fileId: id }) };
function request(payload?: unknown, method = "POST") {
  return new Request("https://glohaus.test/api/boundary", {
    method: payload ? method : "GET",
    headers: {
      origin: "https://glohaus.test",
      "content-type": "application/json",
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
}
const cases = [
  {
    name: "application list",
    scope: "applications.view",
    run: () => workspace(),
  },
  {
    name: "exact application case",
    scope: "applications.view",
    run: () => application(request(), context),
  },
  {
    name: "application decision",
    scope: "applications.view",
    run: () =>
      decide(request({ id, decision: "approved", revision: 1, reason })),
  },
  { name: "course list", scope: "courses.manage", run: () => courses() },
  {
    name: "course publication",
    scope: "courses.manage",
    run: () => publish(request({ id, revision: 1, reason, checks: true })),
  },
  {
    name: "course recognition",
    scope: "certificates.review",
    run: () =>
      recognition(
        request({
          action: "decideRecognition",
          course_id: id,
          revision: 1,
          status: "verified",
          reason,
          expires_at: null,
        }),
      ),
  },
  {
    name: "certificate revocation",
    scope: "certificates.review",
    run: () => certificate(request({ action: "revoke", id, reason })),
  },
  {
    name: "staff support case",
    scope: "enquiries.manage",
    run: () => support(request(), context),
  },
  {
    name: "private evidence download",
    scope: "documents.review",
    run: () => evidence(request(), context),
  },
  {
    name: "support decision",
    scope: "enquiries.manage",
    run: () =>
      supportDecision(
        request({ status: "under_review", note: reason }, "PATCH"),
        context,
      ),
  },
  {
    name: "moderation",
    scope: "content.moderate",
    run: () => manage(request({ type: "post", id, status: "hidden", reason })),
  },
  {
    name: "safety complaint",
    scope: "complaints.manage",
    run: () =>
      manage(request({ type: "report", id, status: "under_review", reason })),
  },
];
beforeEach(() => {
  vi.clearAllMocks();
  state.denial = "";
  for (const key of [
    "ADMIN_DELEGATION_ENABLED",
    "ADMIN_SESSION_ENFORCEMENT_ENABLED",
    "ADMIN_PERMISSION_COVERAGE_VERIFIED",
    "ACADEMY_CERTIFICATES_ENABLED",
    "ACADEMY_COURSE_RECOGNITION_ENABLED",
  ])
    vi.stubEnv(key, "true");
  vi.stubEnv("ADMIN_ATTEMPT_AUDIT_ENABLED", "false");
  state.query.mockImplementation(async (sql: string) => {
    if (sql.includes("require_admin_permission"))
      throw { code: "42501", message: "FORBIDDEN" };
    return { rows: [{ ready: true, data: {} }] };
  });
});
afterEach(() => vi.unstubAllEnvs());
it.each(cases)(
  "denies $name before reading or mutating protected records without its grant",
  async ({ run, scope }) => {
    expect((await run()).status).toBe(403);
    expect(state.query.mock.calls.map(([sql]) => sql)).toEqual([
      "SELECT set_config('app.admin_verified','true',true)",
      "SELECT beauty.require_admin_permission($1,$2,$3)",
    ]);
    expect(state.query.mock.calls[1][1][0]).toBe(scope);
    expect(state.blob).not.toHaveBeenCalled();
  },
);
it.each(cases)(
  "denies $name with expired MFA or a revoked provider session before granting SQL context",
  async ({ run }) => {
    for (const denial of ["MFA_REQUIRED", "FORBIDDEN"] as const) {
      state.denial = denial;
      expect((await run()).status).toBe(403);
      expect(state.query).not.toHaveBeenCalled();
      expect(state.blob).not.toHaveBeenCalled();
    }
  },
);
it.each([
  "ADMIN_DELEGATION_ENABLED",
  "ADMIN_SESSION_ENFORCEMENT_ENABLED",
  "ADMIN_PERMISSION_COVERAGE_VERIFIED",
])("keeps new delegated workspaces closed when %s is missing", async (flag) => {
  vi.stubEnv(flag, "false");
  expect((await workspace()).status).toBe(403);
  expect((await courses()).status).toBe(403);
  expect(state.query).not.toHaveBeenCalled();
});
it("does not turn professional trust or arbitrary account suspension into a delegated permission", async () => {
  for (const payload of [
    { type: "user", id, status: "suspended", reason },
    {
      type: "professionalTrust",
      id,
      verification: "verified",
      standing: "good",
      restrictedUntil: null,
      reason,
    },
  ])
    expect((await manage(request(payload))).status).toBe(403);
  expect(state.query).not.toHaveBeenCalled();
});
