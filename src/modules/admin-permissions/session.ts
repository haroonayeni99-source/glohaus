import type { Account, Identity } from "@/modules/accounts/domain";
import { authorize, AccessError } from "@/modules/accounts/domain";
import type { SqlClient } from "@/modules/accounts/repository";
export async function enforceAdminSession(
  db: SqlClient,
  account: Account,
  identity: Identity,
) {
  if (
    process.env.ADMIN_SESSION_ENFORCEMENT_ENABLED !== "true" ||
    !account.roles.includes("admin") ||
    account.roles.includes("owner")
  )
    return;
  authorize(account, identity, "admin");
  if (!identity.sessionId) throw new AccessError("FORBIDDEN", 403);
  await db.query("SELECT set_config('app.admin_verified','true',true)");
  await db.query("SELECT beauty.check_delegated_admin_session($1::uuid)", [
    identity.sessionId,
  ]);
}
