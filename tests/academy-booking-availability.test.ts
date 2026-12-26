import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/academy/route";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/modules/release-control/server", () => ({ releaseAvailable: async () => true }));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (_role: unknown, work: (db: { query: typeof query }) => unknown) => work({ query }),
}));

const booking = {
  action: "book",
  id: "00000000-0000-4000-8000-000000000001",
  payment_option: "full",
  agreement: "academy-draft-1",
};

function request(body: object) {
  return new Request("https://glohaus.test/api/v1/academy", {
    method: "POST",
    headers: { origin: "https://glohaus.test", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  query.mockReset().mockResolvedValue({ rows: [{ id: booking.id }] });
  vi.stubEnv("GLOHAUS_ISOLATED_PREVIEW_AUTH", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://rqsyakggwmpkqzzogvll.supabase.co");
  vi.stubEnv("DATABASE_URL", "postgres://fixture.rqsyakggwmpkqzzogvll:fixture@aws-0-eu-west-2.pooler.supabase.com:6543/postgres");
  vi.stubEnv("PAYMENT_DATABASE_URL", "postgres://fixture.rqsyakggwmpkqzzogvll:fixture@aws-0-eu-west-2.pooler.supabase.com:6543/postgres");
  vi.stubEnv("ACADEMY_TEST_PAYMENTS", "true");
  vi.stubEnv("ACADEMY_STRIPE_TEST_SECRET", "sk_test_fixture");
  vi.stubEnv("ACADEMY_STRIPE_TEST_WEBHOOK_SECRET", "whsec_fixture");
});
afterEach(() => vi.unstubAllEnvs());

it("refuses production reservations before any write even when test credentials exist", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await POST(request(booking))).status).toBe(503);
  expect(query).not.toHaveBeenCalled();
});

it("preserves trainer applications without enabling payments", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  const result = await POST(request({
    action: "apply", kind: "trainer", name: "Example Studio",
    evidence: "Fictional evidence for a test application.",
    agreement: "academy-draft-1",
  }));
  expect(result.status).toBe(200);
  expect(query).toHaveBeenCalledOnce();
});

it("allows isolated test reservations only with the complete test processor configuration", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("ACADEMY_STRIPE_TEST_WEBHOOK_SECRET", "");
  expect((await POST(request(booking))).status).toBe(503);
  expect(query).not.toHaveBeenCalled();
  vi.stubEnv("ACADEMY_STRIPE_TEST_WEBHOOK_SECRET", "whsec_fixture");
  expect((await POST(request(booking))).status).toBe(200);
  expect(query).toHaveBeenCalledOnce();
});

it("refuses a production payment database inherited by an otherwise isolated preview", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("PAYMENT_DATABASE_URL", "postgres://fixture.tyycrmmczsgnowditnii:fixture@aws-0-eu-west-2.pooler.supabase.com:6543/postgres");
  expect((await POST(request(booking))).status).toBe(503);
  expect(query).not.toHaveBeenCalled();
});
