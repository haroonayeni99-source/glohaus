import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  available: true,
  identity: false,
  account: vi.fn(),
}));
vi.mock("@/lib/identity", () => ({
  getIdentity: async () => {
    if (!state.identity) throw Error("signed out");
    return { authId: "fixture" };
  },
}));
vi.mock("@/lib/page-access", () => ({ pageAccount: state.account }));
vi.mock("@/modules/release-control/server", () => ({
  releaseAvailable: async () => state.available,
}));
vi.mock("@/components/academy/owner-page", () => ({
  AcademyOwnerPage: () => createElement("p", null, "Owner review"),
}));
vi.mock("@/components/academy/public-marketplace", () => ({
  PublicAcademyMarketplace: ({
    courseId,
    trainerId,
  }: {
    courseId?: string;
    trainerId?: string;
  }) =>
    createElement(
      "p",
      null,
      "Public courses " + (courseId ?? trainerId ?? "all"),
    ),
}));
vi.mock("@/components/academy/workspace", () => ({
  AcademyWorkspace: () => createElement("p", null, "Account workspace"),
}));
vi.mock("@/components/public-header", () => ({ PublicHeader: () => null }));
vi.mock("@/components/bottom-navigation", () => ({
  BottomNavigation: () => null,
}));
import AcademyPage from "@/app/academy/page";
import CoursePage from "@/app/academy/courses/[id]/page";
import TrainerPage from "@/app/academy/trainers/[id]/page";
const id = "00000000-0000-4000-8000-000000000083";
beforeEach(() => {
  vi.clearAllMocks();
  state.available = true;
  state.identity = false;
  vi.stubEnv("ACADEMY_ENABLED", "true");
  vi.stubEnv("ACADEMY_APPROVED", "true");
});
it("renders signed-out course discovery before invoking the account helper that redirects to sign-in", async () => {
  expect(
    renderToStaticMarkup(
      await AcademyPage({ searchParams: Promise.resolve({}) }),
    ),
  ).toContain("Public courses all");
  expect(state.account).not.toHaveBeenCalled();
});
it.each([CoursePage, TrainerPage])(
  "renders signed-out listing details without account redirects",
  async (page) => {
    expect(
      renderToStaticMarkup(await page({ params: Promise.resolve({ id }) })),
    ).toContain(id);
    expect(state.account).not.toHaveBeenCalled();
  },
);
it("preserves Owner review when operational release access is unavailable", async () => {
  state.available = false;
  expect(
    renderToStaticMarkup(
      await AcademyPage({ searchParams: Promise.resolve({}) }),
    ),
  ).toContain("Owner review");
  expect(state.account).not.toHaveBeenCalled();
});
