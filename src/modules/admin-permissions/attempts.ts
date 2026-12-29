import "server-only";
import { getIdentity } from "@/lib/identity";
import { withIdentity } from "@/lib/db";
import { AccessError } from "@/modules/accounts/domain";
import { adminPermissions, type AdminPermission } from "./policy";
export type AdministrativeScope = "owner" | "unmapped" | AdminPermission;
/** Only fixed codes leave this boundary. Never persist payloads, error messages,
 * SQL, tokens, request headers, reasons or stack traces. */
export function administrativeFailure(error: unknown) {
  if (error instanceof AccessError) {
    if (error.code === "MFA_REQUIRED") return "mfa_required";
    if (
      [
        "FORBIDDEN",
        "UNAUTHENTICATED",
        "ACCOUNT_INACTIVE",
        "PROFESSIONAL_RESTRICTED",
      ].includes(error.code)
    )
      return "denied";
    if (error.code === "INVALID_REQUEST") return "invalid_request";
  }
  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "42501") return "denied";
    if (error.code === "40001") return "revision_conflict";
    if (error.code === "22023" || error.code === "23514")
      return "invalid_request";
  }
  return "request_failed";
}
export async function recordAdministrativeFailure(
  scope: AdministrativeScope,
  error: unknown,
) {
  if (
    process.env.ADMIN_ATTEMPT_AUDIT_ENABLED !== "true" ||
    !["owner", "unmapped", ...adminPermissions].includes(scope)
  )
    return;
  try {
    const identity = await getIdentity();
    await withIdentity(identity.authId, async (db) => {
      await db.query("SELECT beauty.record_admin_attempt($1,$2)", [
        scope,
        administrativeFailure(error),
      ]);
    });
  } catch {
    /* Reporting failures never replace the original security/business result. */
  }
}
export async function withAdministrativeAttempt<T>(
  scope: AdministrativeScope,
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    await recordAdministrativeFailure(scope, error);
    throw error;
  }
}
