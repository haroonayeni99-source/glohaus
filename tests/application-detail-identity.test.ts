import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("@/lib/page-access", () => ({
  pageAccount: async () => ({ account: { roles: ["owner"] } }),
}));
vi.mock("@/modules/admin/repository", () => ({
  withOwner: async (read: (db: object) => unknown) => read({}),
}));
vi.mock("@/modules/application-discovery/read", () => ({
  discoverApplications: async () => ({
    matches: [
      {
        id: "application-id",
        name: "Private studio fixture",
        email: "private@example.test",
        reference: "Academy application: independent trainer",
        created_at: "2026-12-31T10:00:00Z",
      },
    ],
    direct: {
      id: "application-id",
      topic: "Professional account",
      status: "open",
      message: "Applicant evidence statement",
      created_at: "2026-12-31T10:00:00Z",
      evidence: [],
      events: [],
    },
  }),
}));
import Page from "@/app/admin/applications/page";
it("keeps applicant identity and application date when the exact case replaces its search result", async () => {
  const html = renderToStaticMarkup(
    await Page({ searchParams: Promise.resolve({ q: "application-id" }) }),
  );
  expect(html.match(/Private studio fixture/g)).toHaveLength(1);
  expect(html).toContain("private@example.test");
  expect(html.toLowerCase()).toContain('datetime="2026-12-31t10:00:00z"');
  expect(html).toContain("31/12/2026");
  expect(html).toContain("Applicant evidence statement");
  expect(html).toContain("disabled");
});
