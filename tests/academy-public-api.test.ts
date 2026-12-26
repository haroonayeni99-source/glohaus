import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  enabled: true,
  partners: false,
  query: vi.fn(),
  auth: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  withIdentity: async (identity: string, load: (db: unknown) => unknown) => {
    expect(identity).toBe("");
    return load({ query: state.query });
  },
}));
vi.mock("@/lib/api-account", () => ({ withAccount: state.auth }));
vi.mock("@/modules/admin/repository", () => ({ withOwner: state.auth }));
vi.mock("@/modules/release-control/server", () => ({
  releaseAvailable: async (feature: string) =>
    feature === "academy" ? state.enabled : state.partners,
}));
vi.mock("@/modules/academy/payments", () => ({
  academyPaymentsReady: () => true,
}));
vi.mock("@/modules/notifications/schedule", () => ({
  scheduleNotificationDelivery: () => {},
}));
import { GET } from "@/app/api/v1/academy/route";
beforeEach(() => {
  vi.clearAllMocks();
  state.enabled = true;
  state.partners = false;
  state.query.mockResolvedValue({
    rows: [{ data: { courses: [], trainers: [] } }],
  });
});
it("allows public discovery without an account and never enables payment from public responses", async () => {
  const response = await GET(
    new Request("https://glohaus.test/api/v1/academy?public=1"),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toMatchObject({
    userId: "",
    courses: [],
    bookings: [],
    cases: [],
    paymentsEnabled: false,
    klarnaEnabled: false,
  });
  expect(state.auth).not.toHaveBeenCalled();
  expect(state.query).toHaveBeenCalledWith(
    "SELECT beauty.academy_public_catalogue($1) AS data",
    [false],
  );
});
it("fails closed under hidden, paused or unavailable release policy without reading the catalogue", async () => {
  state.enabled = false;
  const response = await GET(
    new Request("https://glohaus.test/api/v1/academy?public=1&owner=1"),
  );
  expect(response.status).toBe(404);
  expect(state.query).not.toHaveBeenCalled();
  expect(state.auth).not.toHaveBeenCalled();
});
it("passes the separate partnership eligibility decision to the projection", async () => {
  state.partners = true;
  await GET(new Request("https://glohaus.test/api/v1/academy?public=1"));
  expect(state.query).toHaveBeenCalledWith(
    "SELECT beauty.academy_public_catalogue($1) AS data",
    [true],
  );
});
it("returns an unavailable response when the database is unavailable", async () => {
  state.query.mockRejectedValue(Error("private database error"));
  const response = await GET(
    new Request("https://glohaus.test/api/v1/academy?public=1"),
  );
  expect(response.status).toBe(503);
  expect(JSON.stringify(await response.json())).not.toContain(
    "private database error",
  );
});
