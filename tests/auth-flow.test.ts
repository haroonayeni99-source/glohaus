import { describe, expect, it } from "vitest";
import {
  confirmationPlan,
  signedInDestination,
  storedAuthAudience,
} from "@/lib/auth-flow";

describe("auth confirmation flow", () => {
  it("provisions customers to the account by default", () => {
    expect(confirmationPlan(null, {})).toEqual({
      audience: "customer",
      redirectTo: "/account",
    });
  });

  it("preserves a safe customer return path", () => {
    expect(
      confirmationPlan("/p/studio", { glohaus_audience: "customer" }),
    ).toEqual({
      audience: "customer",
      redirectTo: "/p/studio",
    });
  });

  it("unwraps legacy customer onboarding links", () => {
    expect(
      confirmationPlan("/onboarding?returnTo=%2Faccount%2Fbookings", {}),
    ).toEqual({
      audience: "customer",
      redirectTo: "/account/bookings",
    });
  });

  it("keeps professional confirmations in professional onboarding", () => {
    expect(confirmationPlan("/onboarding?intent=professional", {})).toEqual({
      audience: "professional",
      redirectTo: "/onboarding?intent=professional",
    });
    expect(
      confirmationPlan("/account", { glohaus_audience: "professional" }),
    ).toEqual({
      audience: "professional",
      redirectTo: "/onboarding?intent=professional",
    });
  });

  it("rejects unsafe return targets", () => {
    expect(confirmationPlan("/\t/evil.example", {})).toEqual({
      audience: "customer",
      redirectTo: "/account",
    });
    expect(confirmationPlan("//evil.example", {})).toEqual({
      audience: "customer",
      redirectTo: "/account",
    });
    expect(storedAuthAudience({ glohaus_audience: "admin" })).toBeNull();
  });
});

describe("signed-in role routing", () => {
  it("routes owner and admin accounts to administration", () => {
    expect(signedInDestination(["owner"], "customer", "/account")).toBe(
      "/admin",
    );
    expect(
      signedInDestination(["admin"], "professional", "/professional"),
    ).toBe("/admin");
  });

  it("preserves owner sign-in while honouring an existing professional workspace choice", () => {
    expect(
      signedInDestination(
        ["admin", "customer", "owner", "professional"],
        "customer",
        "/account",
      ),
    ).toBe("/admin");
    expect(
      signedInDestination(
        ["admin", "customer", "owner", "professional"],
        "professional",
        "/professional",
      ),
    ).toBe("/professional");
  });

  it("keeps customer and professional views separate when both roles exist", () => {
    expect(
      signedInDestination(["customer", "professional"], "customer", "/account"),
    ).toBe("/account");
    expect(
      signedInDestination(
        ["customer", "professional"],
        "professional",
        "/professional",
      ),
    ).toBe("/professional");
  });

  it("sends professional-only accounts to GLOHAUS PRO from normal sign-in", () => {
    expect(signedInDestination(["professional"], "customer", "/account")).toBe(
      "/professional",
    );
  });

  it("starts professional onboarding when that role is not enrolled yet", () => {
    expect(
      signedInDestination(["customer"], "professional", "/professional"),
    ).toBe("/onboarding?intent=professional");
  });

  it("never accepts an external requested destination", () => {
    expect(
      signedInDestination(["customer"], "customer", "//evil.example"),
    ).toBe("/account");
  });
});

it("returns an existing professional owner to an explicit Analytics journey without changing admin routing", () => {
  const roles = ["owner", "admin", "professional", "customer"];
  expect(
    signedInDestination(
      roles,
      "professional",
      "/professional/analytics-preview?from=2026-12-01&to=2026-12-18",
    ),
  ).toBe("/professional/analytics-preview?from=2026-12-01&to=2026-12-18");
  expect(signedInDestination(roles, "professional", "/admin")).toBe("/admin");
  expect(signedInDestination(roles, "customer", "/professional")).toBe(
    "/admin",
  );
  expect(
    signedInDestination(["owner", "admin"], "professional", "/professional"),
  ).toBe("/admin");
  expect(
    signedInDestination(roles, "professional", "//evil.example/professional"),
  ).toBe("/admin");
  expect(
    signedInDestination(roles, "professional", "/professional-preview"),
  ).toBe("/admin");
});
