import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  auth: vi.fn(),
  access: { visible: true, available: true, reason: "available" },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  withIdentity: async (_identity: string, load: (db: unknown) => unknown) =>
    load({ query: mocks.query }),
}));
vi.mock("@/lib/identity", () => ({
  getIdentity: async () => {
    throw Error("signed out");
  },
}));
import {
  academyBrowsingAccess,
  academyPartnershipBrowsingAccess,
  publicAcademyCatalogue,
} from "@/modules/academy/public-catalogue";
import { publicAcademyProjection } from "@/modules/academy/public-projection";
beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});
it("makes browsing independent of missing operational, payment and Owner flags", async () => {
  vi.stubEnv("ACADEMY_ENABLED", "false");
  vi.stubEnv("ACADEMY_APPROVED", "false");
  vi.stubEnv("OWNER_RELEASE_CONTROLS_ENABLED", "false");
  expect((await academyBrowsingAccess()).available).toBe(true);
  expect(mocks.query).not.toHaveBeenCalled();
});
it("supports an emergency browsing pause and fails closed if enabled persistent controls cannot be read", async () => {
  vi.stubEnv("ACADEMY_BROWSING_ENABLED", "false");
  expect((await academyBrowsingAccess()).available).toBe(false);
  vi.stubEnv("ACADEMY_BROWSING_ENABLED", "true");
  vi.stubEnv("OWNER_RELEASE_CONTROLS_ENABLED", "true");
  mocks.query.mockRejectedValue(Error("database unavailable"));
  expect((await academyBrowsingAccess()).available).toBe(false);
});
it.each([
  ["public", true, true],
  ["coming_soon", true, false],
  ["hidden", false, false],
  ["owner_only", false, false],
  ["invite_only", false, false],
  ["paused", true, false],
])(
  "honours the persisted %s mode for an anonymous visitor",
  async (mode, visible, available) => {
    vi.stubEnv("OWNER_RELEASE_CONTROLS_ENABLED", "true");
    mocks.query.mockResolvedValue({
      rows: [{ access: { mode, invited: false } }],
    });
    expect(await academyBrowsingAccess()).toMatchObject({ visible, available });
  },
);
it("reads a truthful empty catalogue without migration or invented samples when the schema is absent", async () => {
  mocks.query.mockResolvedValue({
    rows: [{ catalogue: false, photos: false }],
  });
  expect(await publicAcademyCatalogue()).toMatchObject({
    courses: [],
    trainers: [],
    bookings: [],
    cases: [],
    userId: "",
  });
  expect(mocks.query).toHaveBeenCalledOnce();
  expect(mocks.query.mock.calls[0][0]).toMatch(/^SELECT /);
});
it("strips private records, unreviewed legacy photos and unverified trainers", () => {
  const result = publicAcademyProjection({
    courses: [
      {
        id: "course",
        status: "published",
        title: "Real course",
        image_url: "https://unreviewed.test/photo",
        share_code: "private",
        instructor: { name: "Teacher", evidence: "private" },
      },
      { id: "draft", status: "draft" },
    ],
    trainers: [
      {
        user_id: "approved",
        status: "verified",
        name: "Educator",
        evidence: "private",
        portfolio: ["private"],
      },
      { user_id: "pending", status: "pending" },
    ],
  });
  expect(result.courses).toHaveLength(1);
  expect(result.trainers).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain("private");
  expect(result.courses[0].image_url).toBeUndefined();
});
it("publishes only permission-projection photo endpoints and hides their private evidence", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const result = publicAcademyProjection(
    {
      courses: [
        {
          status: "published",
          photos: [
            {
              id,
              url: `/api/academy/photos/${id}`,
              kind: "certificate",
              alt_text: "Certificate presentation",
              consent_reference: "private",
            },
            { id: "bad", url: "https://external.test/unapproved" },
          ],
        },
      ],
    },
    true,
  );
  expect(result.courses[0].photos).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain("private");
  expect(JSON.stringify(result)).not.toContain("external.test");
});

it("allows non-payment partnership information without operational prerequisites", async () => {
  vi.stubEnv("ACADEMY_ENABLED", "false");
  vi.stubEnv("ACADEMY_APPROVED", "false");
  vi.stubEnv("OWNER_RELEASE_CONTROLS_ENABLED", "false");
  expect((await academyPartnershipBrowsingAccess()).available).toBe(true);
  expect(mocks.query).not.toHaveBeenCalled();
});
it("retains independent parent and partnership browsing restrictions", async () => {
  vi.stubEnv("OWNER_RELEASE_CONTROLS_ENABLED", "true");
  mocks.query.mockResolvedValueOnce({ rows: [{ access: { mode: "public", invited: false } }] })
    .mockResolvedValueOnce({ rows: [{ access: { mode: "paused", invited: false } }] });
  expect((await academyPartnershipBrowsingAccess()).available).toBe(false);
  expect(mocks.query.mock.calls[1][1]).toEqual([null, "academy-partnerships"]);
  mocks.query.mockClear().mockResolvedValue({ rows: [{ access: { mode: "hidden", invited: false } }] });
  expect((await academyPartnershipBrowsingAccess()).available).toBe(false);
  expect(mocks.query).toHaveBeenCalledOnce();
});
