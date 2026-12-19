/**
 * Academy-first release policy. Callers must derive all approval and actor
 * inputs server-side; this is not authentication, persistence or an approval
 * mechanism. Do not use it to block fulfillment of existing obligations.
 */
export const RELEASE_STATES = [
  "hidden",
  "coming_soon",
  "owner_only",
  "invite_only",
  "public",
  "paused",
] as const;

export type ReleaseState = (typeof RELEASE_STATES)[number];

export interface ReleasePolicyInput {
  /** Untrusted, missing or unknown persisted states fail closed. */
  state: unknown;
  /** Existing regulatory, legal, provider and acceptance checks all passed. */
  releaseApproved?: boolean;
  /** Existing server-side authentication/authorization + feature eligibility passed. */
  actorEligible?: boolean;
  /** Server-verified membership in the feature's pilot allowlist. */
  pilotMember?: boolean;
  /** Verified Owner and existing step-up checks; not a role sent by the client. */
  verifiedOwner?: boolean;
  /** Independently verified isolation from all live payment/provider actions. */
  isolatedTestEnvironment?: boolean;
}

export interface ReleaseAccess {
  state: ReleaseState;
  showTeaser: boolean;
  showDiscovery: boolean;
  startNewActivity: boolean;
  openIsolatedOwnerTest: boolean;
}

export function normalizeReleaseState(state: unknown): ReleaseState {
  return typeof state === "string" &&
    (RELEASE_STATES as readonly string[]).includes(state)
    ? (state as ReleaseState)
    : "hidden";
}

export function evaluateReleaseAccess(input: ReleasePolicyInput): ReleaseAccess {
  const state = normalizeReleaseState(input.state);
  const approved = input.releaseApproved === true;
  const publicAudience = state === "public";
  const invitedAudience =
    state === "invite_only" && input.pilotMember === true;
  const showDiscovery = approved && (publicAudience || invitedAudience);

  return {
    state,
    showTeaser: state === "coming_soon",
    showDiscovery,
    startNewActivity: showDiscovery && input.actorEligible === true,
    openIsolatedOwnerTest:
      (state === "owner_only" || state === "invite_only" || state === "public") &&
      input.verifiedOwner === true &&
      input.isolatedTestEnvironment === true,
  };
}
