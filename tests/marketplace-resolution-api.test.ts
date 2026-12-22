import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
const mocks = vi.hoisted(() => ({
  owner: vi.fn(),
  account: vi.fn(),
  query: vi.fn(),
  allowed: true,
}));
vi.mock("@/modules/admin/repository", () => ({ withOwner: mocks.owner }));
vi.mock("@/lib/api-account", () => ({ withAccount: mocks.account }));
import { GET } from "@/app/api/v1/resolution-centre/route";
beforeEach(() => {
  vi.stubEnv("RESOLUTION_CENTRE_ENABLED", "true");
  vi.clearAllMocks();
  mocks.allowed = true;
  mocks.query.mockResolvedValue({
    rows: [{ data: { cases: [], hasMore: false } }],
  });
  mocks.owner.mockImplementation(async (fn: (db: unknown) => unknown) => {
    if (!mocks.allowed) throw new AccessError("FORBIDDEN", 403);
    return fn({ query: mocks.query });
  });
  mocks.account.mockImplementation(
    async (_: unknown, fn: (db: unknown) => unknown) =>
      fn({ query: mocks.query }),
  );
});
afterEach(() => vi.unstubAllEnvs());
it("requires verified Owner access for the combined staff view", async () => {
  mocks.allowed = false;
  expect(
    (await GET(new Request("https://qa.test/api/v1/resolution-centre?owner=1")))
      .status,
  ).toBe(403);
  expect(mocks.query).not.toHaveBeenCalled();
});
it("keeps participant views account scoped and private", async () => {
  const response = await GET(
    new Request("https://qa.test/api/v1/resolution-centre"),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(mocks.owner).not.toHaveBeenCalled();
  expect(mocks.query).toHaveBeenCalledWith(expect.any(String), [
    false,
    null,
    null,
  ]);
});
it("rejects invalid cursors and disables the route before database access", async () => {
  expect(
    (await GET(new Request("https://qa.test/api/v1/resolution-centre?key=abc")))
      .status,
  ).toBe(400);
  vi.stubEnv("RESOLUTION_CENTRE_ENABLED", "false");
  expect(
    (await GET(new Request("https://qa.test/api/v1/resolution-centre"))).status,
  ).toBe(404);
  expect(mocks.query).not.toHaveBeenCalled();
});
