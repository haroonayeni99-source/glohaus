import type { Account } from "@/modules/accounts/domain";
import { AccessError } from "@/modules/accounts/domain";
/** Read-only owner preview, separate from all public business-suite/worker gates. */
export function ownerAnalyticsPreview(account: Account) {
  return (
    process.env.PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED === "true" &&
    account.status === "active" &&
    !account.deletedAt &&
    (!account.restrictedUntil ||
      Date.parse(account.restrictedUntil) <= Date.now()) &&
    account.roles.includes("owner") &&
    account.roles.includes("professional") &&
    Boolean(account.professionalId)
  );
}
export function requireOwnerAnalyticsPreview(account: Account) {
  if (!ownerAnalyticsPreview(account)) throw new AccessError("FORBIDDEN", 403);
}
