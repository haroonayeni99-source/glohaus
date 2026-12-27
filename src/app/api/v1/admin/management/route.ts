import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { withOwner } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  adminManagementChange,
  adminDelegationReady,
} from "@/modules/admin-permissions/management";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const v = adminManagementChange.safeParse(await smallJson(request, 8192));
    if (!v.success) throw new AccessError("INVALID_REQUEST", 400);
    const saved = await withOwner(async (db) => {
      if (!adminDelegationReady()) throw new AccessError("UNAVAILABLE", 503);
      const p = v.data;
      if (p.action === "invite")
        return (
          await db.query<{ id: string }>(
            "SELECT beauty.owner_invite_admin($1,$2) AS id",
            [p.email, p.permissions],
          )
        ).rows[0];
      if (p.action === "revokeInvitation")
        await db.query("SELECT beauty.owner_revoke_admin_invitation($1)", [
          p.id,
        ]);
      else
        await db.query("SELECT beauty.owner_set_admin_access($1,$2,$3,$4)", [
          p.id,
          p.enabled,
          p.permissions,
          p.revision,
        ]);
      return {};
    });
    scheduleNotificationDelivery();
    return json({ saved: true, ...saved });
  } catch (e) {
    return apiError(e);
  }
}
