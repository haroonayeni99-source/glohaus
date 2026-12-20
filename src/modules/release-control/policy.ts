export const releaseModes = [
  "public",
  "coming_soon",
  "hidden",
  "owner_only",
  "invite_only",
  "paused",
] as const;
export type ReleaseMode = (typeof releaseModes)[number];
export type ReleaseDecision = {
  visible: boolean;
  available: boolean;
  reason: string;
};
/** Called only after normal account/resource authorisation; never replaces it. */
export function releaseDecision(input: {
  mode: ReleaseMode;
  authorised: boolean;
  owner: boolean;
  invited: boolean;
  prerequisitesSatisfied: boolean;
  operation: "discover" | "new_activity" | "existing_obligation";
}): ReleaseDecision {
  if (!input.authorised)
    return { visible: false, available: false, reason: "forbidden" };
  // Refunds, cancellations, access to existing records and settlement remain
  // protected by their ordinary business rules; hiding acquisition cannot erase obligations.
  if (input.operation === "existing_obligation")
    return { visible: true, available: true, reason: "existing_obligation" };
  const audience =
    input.mode === "public" ||
    (input.mode === "owner_only" && input.owner) ||
    (input.mode === "invite_only" && (input.owner || input.invited));
  const visible =
    audience || input.mode === "coming_soon" || input.mode === "paused";
  if (!input.prerequisitesSatisfied)
    return { visible, available: false, reason: "mandatory_gate" };
  return {
    visible,
    available: audience,
    reason: audience ? "available" : input.mode,
  };
}
