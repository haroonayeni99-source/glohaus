import { describe, expect, it } from "vitest";
import {
  evaluateReleaseAccess,
  normalizeReleaseState,
  RELEASE_STATES,
} from "../src/modules/release-controls/policy";

describe("release controls policy", () => {
  it.each(RELEASE_STATES)("never grants new activity without approval (%s)", (state) => {
    expect(
      evaluateReleaseAccess({
        state,
        actorEligible: true,
        pilotMember: true,
        verifiedOwner: true,
        isolatedTestEnvironment: true,
      }).startNewActivity,
    ).toBe(false);
  });

  it.each([undefined, null, "", "PUBLIC", "unknown", 1, {}])(
    "fails closed on an unknown or missing release state",
    (state) => {
      expect(normalizeReleaseState(state)).toBe("hidden");
      expect(
        evaluateReleaseAccess({
          state,
          releaseApproved: true,
          actorEligible: true,
          verifiedOwner: true,
          isolatedTestEnvironment: true,
        }),
      ).toEqual({
        state: "hidden",
        showTeaser: false,
        showDiscovery: false,
        startNewActivity: false,
        openIsolatedOwnerTest: false,
      });
    },
  );

  it("shows a coming-soon teaser without allowing discovery or booking", () => {
    expect(
      evaluateReleaseAccess({
        state: "coming_soon",
        releaseApproved: true,
        actorEligible: true,
      }),
    ).toEqual({
      state: "coming_soon",
      showTeaser: true,
      showDiscovery: false,
      startNewActivity: false,
      openIsolatedOwnerTest: false,
    });
  });

  it("allows discovery but requires existing authorization before public activity", () => {
    const input = { state: "public", releaseApproved: true };
    expect(evaluateReleaseAccess(input).showDiscovery).toBe(true);
    expect(evaluateReleaseAccess(input).startNewActivity).toBe(false);
    expect(
      evaluateReleaseAccess({ ...input, actorEligible: true }).startNewActivity,
    ).toBe(true);
  });

  it("requires verified pilot membership plus approval and existing eligibility", () => {
    const input = { state: "invite_only", releaseApproved: true, actorEligible: true };
    expect(evaluateReleaseAccess(input).showDiscovery).toBe(false);
    expect(evaluateReleaseAccess(input).startNewActivity).toBe(false);
    expect(
      evaluateReleaseAccess({ ...input, pilotMember: true }).startNewActivity,
    ).toBe(true);
    expect(
      evaluateReleaseAccess({ ...input, pilotMember: true, releaseApproved: false })
        .startNewActivity,
    ).toBe(false);
  });

  it("keeps owner-only testing isolated and separate from real activity", () => {
    const input = { state: "owner_only", verifiedOwner: true };
    expect(evaluateReleaseAccess(input).openIsolatedOwnerTest).toBe(false);
    expect(
      evaluateReleaseAccess({ ...input, isolatedTestEnvironment: true }).openIsolatedOwnerTest,
    ).toBe(true);
    expect(
      evaluateReleaseAccess({
        ...input,
        isolatedTestEnvironment: true,
        releaseApproved: true,
        actorEligible: true,
      }).startNewActivity,
    ).toBe(false);
    expect(
      evaluateReleaseAccess({
        state: "owner_only", isolatedTestEnvironment: true,
      }).openIsolatedOwnerTest,
    ).toBe(false);
  });

  it("closes new activity and test workspace when paused", () => {
    const access = evaluateReleaseAccess({
      state: "paused",
      releaseApproved: true,
      actorEligible: true,
      pilotMember: true,
      verifiedOwner: true,
      isolatedTestEnvironment: true,
    });
    expect(access.startNewActivity).toBe(false);
    expect(access.showDiscovery).toBe(false);
    expect(access.openIsolatedOwnerTest).toBe(false);
  });
});
