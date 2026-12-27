import { enforceAdminSession } from "@/modules/admin-permissions/session";
import { recordProfessionalVisit } from "@/modules/professional-activity/repository";
import "server-only";
import { getIdentity } from "./identity";
import { withIdentity } from "./db";
import { authorize, type Account, type Role } from "@/modules/accounts/domain";
import { findAccount, type SqlClient } from "@/modules/accounts/repository";
export async function withAccount<T>(
  role: Role | undefined,
  work: (db: SqlClient, account: Account) => Promise<T>,
) {
  const identity = await getIdentity();
  return withIdentity(identity.authId, async (db) => {
    const account = authorize(
      await findAccount(db, identity.authId),
      identity,
      role,
    );
    await enforceAdminSession(db, account, identity);
    await recordProfessionalVisit(db, account);
    return work(db, account);
  });
}
