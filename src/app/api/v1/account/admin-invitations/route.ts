import { z } from "zod";
import { getIdentity } from "@/lib/identity";
import { withIdentity } from "@/lib/db";
import { authorize, AccessError } from "@/modules/accounts/domain";
import { findAccount } from "@/modules/accounts/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const p = z
      .object({ id: z.uuid() })
      .strict()
      .safeParse(await smallJson(request, 1024));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    const identity = await getIdentity();
    if (
      identity.secondFactorAge === null ||
      !Number.isFinite(identity.secondFactorAge) ||
      identity.secondFactorAge < 0 ||
      identity.secondFactorAge > 720
    )
      throw new AccessError("MFA_REQUIRED", 403);
    await withIdentity(identity.authId, async (db) => {
      authorize(await findAccount(db, identity.authId), identity);
      if (!adminDelegationReady()) throw new AccessError("UNAVAILABLE", 503);
      await db.query("SELECT set_config('app.admin_verified','true',true)");
      await db.query("SELECT beauty.accept_my_admin_invitation($1)", [
        p.data.id,
      ]);
    });
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
