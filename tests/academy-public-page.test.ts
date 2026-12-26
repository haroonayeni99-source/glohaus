import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("@/modules/academy/public-catalogue", () => ({
  academyBrowsingAccess: async () => ({
    visible: true,
    available: true,
    reason: "available",
  }),
  publicAcademyCatalogue: async () => ({
    courses: [],
    trainers: [],
    bookings: [],
    reviews: [],
    cases: [],
    userId: "",
    partnersEnabled: false,
    klarnaEnabled: false,
  }),
}));
vi.mock("@/components/public-header", () => ({ PublicHeader: () => null }));
vi.mock("@/components/bottom-navigation", () => ({
  BottomNavigation: () => null,
}));
vi.mock("@/components/academy/public-browse", () => ({
  PublicAcademyBrowse: () => createElement("h1", null, "Find Courses"),
}));
vi.mock("@/components/academy/owner-page", () => ({
  AcademyOwnerPage: () => {
    throw Error("Public page must not require Owner");
  },
}));
import AcademyPage from "@/app/academy/page";
it("renders Find Courses directly without an account helper or Owner preview", async () => {
  expect(renderToStaticMarkup(await AcademyPage())).toContain("Find Courses");
});
