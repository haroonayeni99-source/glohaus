// @vitest-environment jsdom
import { createElement } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AcademyOwnerPage } from "@/components/academy/owner-page";

const state = vi.hoisted(() => ({ signedIn: true, role: "owner", status: "active", mfa: 5 as number | null, down: false }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("not-found"); } }));
vi.mock("@/lib/identity", () => ({
  getIdentity: async () => {
    if (!state.signedIn) throw new Error("no session");
    return { authId: "owner-test", secondFactorAge: state.mfa };
  },
}));
vi.mock("@/lib/db", () => ({
  withIdentity: async (_id: string, callback: (db: unknown) => unknown) => {
    if (state.down) throw new Error("DB unavailable");
    return callback({});
  },
}));
vi.mock("@/modules/accounts/repository", () => ({
  findAccount: async () => ({ authId: "owner-test", roles: [state.role], status: state.status }),
}));
vi.mock("@/components/academy/owner-visual-preview", () => ({
  OwnerVisualPreview: () => createElement("p", null, "Private Academy sample"),
}));
vi.mock("@/components/public-header", () => ({ PublicHeader: () => null }));
vi.mock("@/components/bottom-navigation", () => ({ BottomNavigation: () => null }));
vi.mock("@/components/auth-frame", () => ({ AuthFrame: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/access-message", () => ({ AccessMessage: ({ code }: { code: string }) => createElement("p", null, code) }));

beforeEach(() => Object.assign(state, { signedIn: true, role: "owner", status: "active", mfa: 5, down: false }));

it("renders Academy for an active MFA-verified Owner", async () => {
  expect(renderToStaticMarkup(await AcademyOwnerPage({ section: "Courses" }))).toContain("Private Academy sample");
});

it.each([
  { signedIn: false },
  { role: "customer" },
  { role: "admin" },
  { status: "suspended" },
  { down: true },
])("fails closed without eligible Owner access (%j)", async override => {
  Object.assign(state, override);
  await expect(AcademyOwnerPage({ section: "Courses" })).rejects.toThrow("not-found");
});

it("requires MFA before rendering the Owner application", async () => {
  state.mfa = null;
  expect(renderToStaticMarkup(await AcademyOwnerPage({ section: "Courses" }))).toContain("MFA_REQUIRED");
});
