import { afterEach, expect, it, vi } from "vitest";
import {
  ownerAnalyticsPreview,
  requireOwnerAnalyticsPreview,
} from "@/modules/professional-business/owner-preview";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { professionalSections } from "@/modules/professional-business/navigation";
import type { Account } from "@/modules/accounts/domain";
const account: Account = {
  id: "owner",
  authId: "verified",
  email: "owner@example.test",
  displayName: "Owner",
  status: "active",
  roles: ["owner", "professional"],
  professionalId: "own-professional",
};
afterEach(() => vi.unstubAllEnvs());
it("requires the separate preview flag, verified owner role and professional relationship", () => {
  vi.stubEnv("PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED", "false");
  expect(ownerAnalyticsPreview(account)).toBe(false);
  vi.stubEnv("PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED", "true");
  expect(ownerAnalyticsPreview(account)).toBe(true);
  for (const change of [
    { roles: ["professional"] },
    { roles: ["admin", "professional"] },
    { roles: ["owner"] },
    { professionalId: null },
    { status: "suspended" },
    { deletedAt: new Date().toISOString() },
    { restrictedUntil: "2099-01-01" },
    { restrictedUntil: "invalid" },
  ]) {
    expect(ownerAnalyticsPreview({ ...account, ...change } as Account)).toBe(
      false,
    );
    expect(() =>
      requireOwnerAnalyticsPreview({ ...account, ...change } as Account),
    ).toThrow("FORBIDDEN");
  }
});
it("opens only the owner analytics destination and leaves every business-suite gate closed", () => {
  vi.stubEnv("PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED", "true");
  vi.stubEnv("PROFESSIONAL_BUSINESS_SUITE_ENABLED", "false");
  vi.stubEnv("PROFESSIONAL_BUSINESS_SUITE_TEST_PROFESSIONAL_IDS", "");
  const sections = professionalSections(false, ownerAnalyticsPreview(account));
  expect(sections.find((s) => s.label === "Analytics")?.href).toBe(
    "/professional/analytics-preview",
  );
  expect(JSON.stringify(sections)).not.toContain("/professional/business");
  expect(businessSuiteReady(account.professionalId!)).toBe(false);
  expect(
    professionalSections(false).find((s) => s.label === "Analytics")?.href,
  ).toBe("/professional/performance");
});
