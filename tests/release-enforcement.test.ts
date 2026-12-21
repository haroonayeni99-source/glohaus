import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  releaseAvailable,
  releaseSnapshot,
} from "@/modules/release-control/server";
const query = vi.hoisted(() => vi.fn());
const identity = vi.hoisted(() => vi.fn());
const account = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({
  withIdentity: (id: string, fn: (db: unknown) => unknown) => fn({ query }),
}));
vi.mock("@/lib/identity", () => ({ getIdentity: identity }));
vi.mock("@/modules/accounts/repository", () => ({ findAccount: account }));
beforeEach(() => {
  vi.stubEnv("OWNER_RELEASE_CONTROLS_ENABLED", "true");
  identity.mockResolvedValue({ authId: "auth", secondFactorAge: 1 });
  account.mockResolvedValue({
    authId: "auth",
    status: "active",
    roles: ["owner"],
    id: "owner",
  });
  query.mockResolvedValue({
    rows: [
      {
        feature: "marketplace-services",
        access: { mode: "owner_only", invited: false },
      },
    ],
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("requires current owner MFA and blocks production actions during owner previews", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect(await releaseAvailable("marketplace-services")).toBe(true);
  expect(await releaseAvailable("marketplace-services", true)).toBe(false);
  identity.mockResolvedValue({ authId: "auth", secondFactorAge: null });
  expect(await releaseAvailable("marketplace-services")).toBe(false);
});
it("rejects a missing parent gate, missing feature and unavailable database", async () => {
  query.mockResolvedValue({
    rows: [{ feature: "business-waiting", access: { mode: "public" } }],
  });
  expect(await releaseAvailable("business-waiting")).toBe(false);
  expect(await releaseAvailable("missing")).toBe(false);
  query.mockRejectedValue(new Error("offline"));
  expect(await releaseAvailable("marketplace-services")).toBe(false);
});
it("requires independent Academy approval and binds invites to active accounts", async () => {
  account.mockResolvedValue({
    authId: "auth",
    status: "active",
    roles: ["customer"],
    id: "learner",
  });
  query.mockResolvedValue({
    rows: [
      { feature: "academy", access: { mode: "invite_only", invited: true } },
    ],
  });
  vi.stubEnv("ACADEMY_ENABLED", "true");
  vi.stubEnv("ACADEMY_APPROVED", "false");
  expect((await releaseSnapshot(["academy"])).academy.reason).toBe(
    "mandatory_gate",
  );
  vi.stubEnv("ACADEMY_APPROVED", "true");
  expect(await releaseAvailable("academy")).toBe(true);
  expect(query).toHaveBeenCalledWith(expect.any(String), [
    ["academy"],
    "learner",
  ]);
  account.mockResolvedValue({
    authId: "auth",
    status: "suspended",
    roles: ["customer"],
    id: "learner",
  });
  expect(await releaseAvailable("academy")).toBe(false);
});
it("preserves existing acquisition and denies new features until enforcement is enabled", async () => {
  vi.stubEnv("OWNER_RELEASE_CONTROLS_ENABLED", "false");
  expect(await releaseAvailable("marketplace-products")).toBe(true);
  expect(await releaseAvailable("academy")).toBe(false);
  expect(query).not.toHaveBeenCalled();
});

it("requires separate public Academy activation even after technical approval", async () => {
  vi.stubEnv("ACADEMY_ENABLED", "true");
  vi.stubEnv("ACADEMY_APPROVED", "true");
  vi.stubEnv("ACADEMY_PUBLIC_ACTIVATION_APPROVED", "false");
  query.mockResolvedValue({ rows: [{ feature: "academy", access: { mode: "public" } }] });
  expect(await releaseAvailable("academy")).toBe(false);
  query.mockResolvedValue({ rows: [{ feature: "academy", access: { mode: "owner_only" } }] });
  expect(await releaseAvailable("academy")).toBe(true);
});
it("keeps existing LIVE eligibility independent of release approval variables", async () => {
  query.mockResolvedValue({ rows: [{ feature: "live", access: { mode: "public" } }] });
  expect(await releaseAvailable("live")).toBe(true);
  query.mockResolvedValue({ rows: [{ feature: "live", access: { mode: "hidden" } }] });
  expect(await releaseAvailable("live")).toBe(false);
});
