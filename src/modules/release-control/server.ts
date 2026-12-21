import "server-only";
import { withIdentity } from "@/lib/db";
import { getIdentity } from "@/lib/identity";
import { authorize, type Identity } from "@/modules/accounts/domain";
import { findAccount } from "@/modules/accounts/repository";
import {
  releaseDecision,
  releaseModes,
  type ReleaseMode,
  type ReleaseDecision,
} from "./policy";
import { featureChain } from "./routes";
import { releaseCatalogue } from "./catalogue";
const deny = { visible: false, available: false, reason: "hidden" };
const allow = { visible: true, available: true, reason: "available" };
export function controlsEnabled() {
  return process.env.OWNER_RELEASE_CONTROLS_ENABLED === "true";
}
export function prerequisites(feature: string) {
  switch (feature) {
    case "academy":
    case "academy-partnerships":
      return (
        process.env.ACADEMY_ENABLED === "true" &&
        process.env.ACADEMY_APPROVED === "true"
      );
    case "tattoo-artistry":
    case "body-piercing":
      return process.env.REGULATED_SPECIALTIES_APPROVED === "true";
    case "live":
      // Preserve the existing room configuration and eligibility checks.
      return true;
    case "rewards":
      return (
        process.env[feature.toUpperCase() + "_RELEASE_APPROVED"] === "true"
      );
    default:
      return releaseCatalogue.some((f) => f.id === feature);
  }
}
export async function releaseSnapshot(
  features: string[],
  verified?: Identity | null,
  externalAction = false,
): Promise<Record<string, ReleaseDecision>> {
  const unique = [...new Set(features)];
  const result: Record<string, ReleaseDecision> = {};
  for (const id of unique)
    result[id] =
      !controlsEnabled() &&
      releaseCatalogue.some((f) => f.id === id) &&
      ![
        "academy",
        "academy-partnerships",
        "tattoo-artistry",
        "body-piercing",
      ].includes(id)
        ? allow
        : deny;
  if (!controlsEnabled() || !unique.length) return result;
  try {
    const identity =
      verified === undefined ? await getIdentity().catch(() => null) : verified;
    return await withIdentity(identity?.authId ?? "", async (db) => {
      let owner = false,
        userId: string | null = null;
      if (identity) {
        const account = await findAccount(db, identity.authId);
        if (account) {
          userId = authorize(account, identity).id;
          if (account.roles.includes("owner")) {
            try {
              authorize(account, identity, "admin");
              owner = true;
            } catch {
              owner = false;
            }
          }
        }
      }
      const { rows } = await db.query<{
        feature: string;
        access: { mode: ReleaseMode; invited: boolean };
      }>(
        "SELECT feature, beauty.feature_release_access(feature,$2::uuid) AS access FROM unnest($1::text[]) AS f(feature)",
        [unique, userId],
      );
      const resolved = { ...result };
      for (const { feature, access } of rows) {
        if (!releaseModes.includes(access?.mode)) continue;
        resolved[feature] = releaseDecision({
          mode: access.mode,
          authorised: true,
          owner,
          invited: access.invited === true,
          prerequisitesSatisfied:
            prerequisites(feature) &&
            !(["academy", "academy-partnerships"].includes(feature) &&
              access.mode === "public" && process.env.ACADEMY_PUBLIC_ACTIVATION_APPROVED !== "true") &&
            !(
              externalAction &&
              access.mode === "owner_only" &&
              process.env.VERCEL_ENV === "production"
            ),
          operation: "new_activity",
        });
      }
      return resolved;
    });
  } catch {
    return result;
  }
}
export async function releaseAvailable(
  feature: string,
  externalAction = false,
) {
  const ids = featureChain(feature);
  const snapshot = await releaseSnapshot(ids, undefined, externalAction);
  return ids.every((id) => snapshot[id]?.available);
}
