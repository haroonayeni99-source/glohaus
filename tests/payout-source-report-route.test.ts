import { beforeEach, afterEach, it, expect, vi } from "vitest";
const state = vi.hoisted(() => ({ owner: vi.fn(), query: vi.fn() }));
vi.mock("@/modules/admin/repository", () => ({ withOwner: state.owner }));
import { GET } from "@/app/api/v1/admin/payout-sources/route";
import { AccessError } from "@/modules/accounts/domain";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PAYOUT_SOURCE_ALLOCATION_ENABLED", "true");
  state.owner.mockImplementation(async (fn: (db: unknown) => unknown) =>
    fn({ query: state.query }),
  );
  state.query.mockResolvedValue({
    rows: [
      {
        data: [
          {
            attribution: "unconfirmed",
            bank_status: "unconfirmed",
            sources: [],
          },
        ],
      },
    ],
  });
});
afterEach(() => vi.unstubAllEnvs());
it("uses the Owner boundary and returns independent unknown source/bank statuses without inventing membership", async () => {
  const response = await GET();
  expect(response.status).toBe(200);
  expect(state.owner).toHaveBeenCalledOnce();
  expect(state.query).toHaveBeenCalledWith(
    "SELECT beauty.owner_payout_source_reconciliation() AS data",
  );
  expect(await response.json()).toEqual([
    { attribution: "unconfirmed", bank_status: "unconfirmed", sources: [] },
  ]);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});
it("denies signed-in non-Owner before reading protected financial identities", async () => {
  state.owner.mockRejectedValue(new AccessError("FORBIDDEN", 403));
  expect((await GET()).status).toBe(403);
  expect(state.query).not.toHaveBeenCalled();
});
it("leaves the new report unavailable with release flag OFF", async () => {
  vi.stubEnv("PAYOUT_SOURCE_ALLOCATION_ENABLED", "false");
  expect((await GET()).status).toBe(404);
  expect(state.owner).not.toHaveBeenCalled();
  expect(state.query).not.toHaveBeenCalled();
});
