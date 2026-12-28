import { beforeEach, expect, it, vi } from "vitest";
const stub = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({
  withIdentity: async (auth: string, work: (db: unknown) => unknown) => {
    expect(auth).toBe("");
    return work({ query: stub.query });
  },
}));
import { publicAcademyCatalogue } from "@/modules/academy/public-catalogue";
beforeEach(() => vi.resetAllMocks());
it("uses the final public wrapper when consent media exists", async () => {
  stub.query
    .mockResolvedValueOnce({ rows: [{ catalogue: true, photos: true }] })
    .mockResolvedValueOnce({
      rows: [
        {
          data: {
            courses: [
              { id: "eligible", trainer_id: "trainer", status: "published" },
            ],
            trainers: [],
            reviews: [
              { trainer_id: "trainer", rating: 5, body: "Verified feedback" },
            ],
          },
        },
      ],
    });
  expect((await publicAcademyCatalogue()).reviews).toMatchObject([
    { rating: 5, body: "Verified feedback" },
  ]);
  expect(stub.query).toHaveBeenLastCalledWith(
    "SELECT beauty.academy_public_catalogue(true) AS data",
  );
});
it("preserves the legacy read without new media functions", async () => {
  stub.query
    .mockResolvedValueOnce({ rows: [{ catalogue: true, photos: false }] })
    .mockResolvedValueOnce({ rows: [{ data: { courses: [], trainers: [] } }] });
  expect((await publicAcademyCatalogue()).courses).toEqual([]);
  expect(stub.query).toHaveBeenLastCalledWith(
    "SELECT beauty.academy_public_catalogue(true) AS data",
  );
});
it("does not call missing schema functions", async () => {
  stub.query.mockResolvedValueOnce({
    rows: [{ catalogue: false, photos: false }],
  });
  expect((await publicAcademyCatalogue()).courses).toEqual([]);
  expect(stub.query).toHaveBeenCalledTimes(1);
});
