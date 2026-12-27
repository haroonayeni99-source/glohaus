import { enforceAdminSession } from "@/modules/admin-permissions/session";
import { cache } from "react";
import { recordProfessionalVisit } from "@/modules/professional-activity/repository";
import "server-only";
import { redirect } from "next/navigation";
import { getIdentity } from "./identity";
import { safeReturnTo } from "./return-to";
import { withIdentity } from "./db";
import {
  accountDatabaseUnavailable,
  supabaseAccount,
} from "./account-supabase-fallback";
import { findAccount } from "@/modules/accounts/repository";
import {
  AccessError,
  authorize,
  type Role,
  type Account,
} from "@/modules/accounts/domain";

export const pageAccount = cache(async function pageAccount(
  role?: Role,
  returnTo?: string,
): Promise<
  | { account: Account; error: null }
  | { account: null; error: AccessError["code"] }
> {
  try {
    const identity = await getIdentity();
    try {
      const account = await withIdentity(identity.authId, async (db) => {
        const account = authorize(
          await findAccount(db, identity.authId),
          identity,
          role,
        );
        await enforceAdminSession(db, account, identity);
        await recordProfessionalVisit(db, account);
        return account;
      });

      return { account, error: null };
    } catch (error) {
      if (!accountDatabaseUnavailable(error)) throw error;

      const account = authorize(await supabaseAccount(), identity, role);
      if (
        process.env.ADMIN_SESSION_ENFORCEMENT_ENABLED === "true" &&
        account.roles.includes("admin") &&
        !account.roles.includes("owner")
      )
        throw new AccessError("UNAVAILABLE", 503);

      return { account, error: null };
    }
  } catch (error) {
    if (error instanceof AccessError) {
      if (error.code === "UNAUTHENTICATED") {
        const signIn =
          role === "professional" ? "/professional/sign-in" : "/sign-in";
        const destination = safeReturnTo(returnTo, "");
        redirect(
          destination
            ? `${signIn}?${new URLSearchParams({ returnTo: destination })}`
            : signIn,
        );
      }
      if (error.code === "ONBOARDING_REQUIRED")
        redirect(
          role === "professional"
            ? "/onboarding?intent=professional"
            : role === "customer"
              ? "/onboarding?intent=customer"
              : "/onboarding",
        );
      return { account: null, error: error.code };
    }
    console.error("Workspace unavailable", {
      type: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message : String(error),
      code:
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code ?? "")
          : "",
    });
    return { account: null, error: "UNAVAILABLE" };
  }
});
