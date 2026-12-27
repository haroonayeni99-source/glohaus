import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
const id = "00000000-0000-4000-8000-000000000083";
const state = vi.hoisted(() => ({
  visible: true,
  available: true,
  reason: "available",
  account: vi.fn(),
}));
vi.mock("@/lib/page-access", () => ({ pageAccount: state.account }));
vi.mock("@/modules/academy/public-catalogue", () => ({
  academyBrowsingAccess: async () => state,
  publicAcademyCatalogue: async () => ({
    courses: [{ id: "00000000-0000-4000-8000-000000000083" }],
    trainers: [{ user_id: "00000000-0000-4000-8000-000000000083" }],
  }),
}));
vi.mock("@/components/academy/public-browse", () => ({
  PublicAcademyBrowse: ({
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
vi.mock("@/components/public-header", () => ({ PublicHeader: () => null }));
vi.mock("@/components/bottom-navigation", () => ({
  BottomNavigation: () => null,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Error("NOT_FOUND");
  },
}));
import AcademyPage from "@/app/academy/page";
import CoursePage from "@/app/academy/courses/[id]/page";
import TrainerPage from "@/app/academy/trainers/[id]/page";
beforeEach(() => {
  vi.clearAllMocks();
  state.visible = true;
  state.available = true;
  state.reason = "available";
});
it("renders signed-out discovery without an account helper", async () => {
  expect(renderToStaticMarkup(await AcademyPage())).toContain(
    "Public courses all",
  );
  expect(state.account).not.toHaveBeenCalled();
});
it.each([CoursePage, TrainerPage])(
  "renders only available public listing details without an account redirect",
  async (page) => {
    expect(
      renderToStaticMarkup(await page({ params: Promise.resolve({ id }) })),
    ).toContain(id);
    expect(state.account).not.toHaveBeenCalled();
    state.available = false;
    await expect(page({ params: Promise.resolve({ id }) })).rejects.toThrow(
      "NOT_FOUND",
    );
  },
);
it("honours coming-soon and hidden browsing modes without exposing Owner controls", async () => {
  state.available = false;
  state.reason = "coming_soon";
  expect(renderToStaticMarkup(await AcademyPage())).toContain(
    "Academy is coming soon",
  );
  state.visible = false;
  await expect(AcademyPage()).rejects.toThrow("NOT_FOUND");
  expect(state.account).not.toHaveBeenCalled();
});
