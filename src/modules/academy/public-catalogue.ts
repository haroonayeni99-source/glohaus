import "server-only";
import { withIdentity } from "@/lib/db";
import { getIdentity } from "@/lib/identity";
import { authorize } from "@/modules/accounts/domain";
import { findAccount } from "@/modules/accounts/repository";
import {
  releaseDecision,
  releaseModes,
  type ReleaseDecision,
  type ReleaseMode,
} from "@/modules/release-control/policy";
import {
  emptyPublicAcademy,
  publicAcademyProjection,
} from "./public-projection";
import type { Overview } from "@/components/academy/shared";

const hidden = { visible: false, available: false, reason: "hidden" };
/** Browsing is independent of enrolment, schema writes and payment approval.
 * Once persistent Owner controls are enabled, all six modes still apply. */
async function academyFeatureBrowsingAccess(feature: "academy" | "academy-partnerships"): Promise<ReleaseDecision> {
  if (process.env.ACADEMY_BROWSING_ENABLED === "false") return hidden;
  if (process.env.OWNER_RELEASE_CONTROLS_ENABLED !== "true")
    return { visible: true, available: true, reason: "available" };
  try {
    const identity = await getIdentity().catch(() => null);
    return await withIdentity(identity?.authId ?? "", async (db) => {
      let owner = false,
        userId: string | null = null;
      if (identity) {
        const account = authorize(
          await findAccount(db, identity.authId),
          identity,
        );
        userId = account.id;
        if (account.roles.includes("owner")) {
          try {
            authorize(account, identity, "admin");
            owner = true;
          } catch {}
        }
      }
      const access = (
        await db.query<{ access: { mode: ReleaseMode; invited: boolean } }>(
          "SELECT beauty.feature_release_access($2::text,$1::uuid) AS access",
          [userId, feature],
        )
      ).rows[0]?.access;
      if (!access || !releaseModes.includes(access.mode)) return hidden;
      return releaseDecision({
        mode: access.mode,
        authorised: true,
        owner,
        invited: access.invited === true,
        prerequisitesSatisfied: true,
        operation: "discover",
      });
    });
  } catch {
    return hidden;
  }
}
export function academyBrowsingAccess() {
  return academyFeatureBrowsingAccess("academy");
}
/** Informational partnerships browsing grants no application, teaching or payment access. */
export async function academyPartnershipBrowsingAccess(): Promise<ReleaseDecision> {
  const parent = await academyBrowsingAccess();
  if (!parent.available) return parent;
  return academyFeatureBrowsingAccess("academy-partnerships");
}
export async function publicAcademyCatalogue(): Promise<Overview> {
  return withIdentity("", async (db) => {
    const ready = (
      await db.query<{ catalogue: boolean; photos: boolean }>(
        "SELECT to_regprocedure('beauty.academy_public_catalogue(boolean)') IS NOT NULL AS catalogue,to_regprocedure('beauty.academy_consent_catalogue(boolean)') IS NOT NULL AS photos",
      )
    ).rows[0];
    // No production Academy schema means no approved production listings. This
    // read-only empty state does not run migrations or manufacture examples.
    if (!ready?.catalogue) return emptyPublicAcademy();
    const raw = (
      await db.query<{
        data: {
          courses: Record<string, unknown>[];
          trainers: Record<string, unknown>[];
        };
      }>(
        ready.photos
          ? "SELECT beauty.academy_consent_catalogue(true) AS data"
          : "SELECT beauty.academy_public_catalogue(true) AS data",
      )
    ).rows[0].data;
    return publicAcademyProjection(raw, ready.photos);
  });
}
