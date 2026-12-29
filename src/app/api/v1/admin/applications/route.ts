import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import type { SqlClient } from "@/modules/accounts/repository";
import { withOwner, withAdminCapability } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { decisionInput } from "@/modules/applications/domain";
import { AccessError } from "@/modules/accounts/domain";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = decisionInput.safeParse(await smallJson(request, 8192));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const work = async (db: SqlClient) => {
      const ready = (
        await db.query<{ ready: boolean }>(
          "SELECT to_regprocedure('beauty.owner_decide_application(uuid,text,text,integer)') IS NOT NULL AS ready",
        )
      ).rows[0].ready;
      if (!ready) throw new AccessError("UNAVAILABLE", 503);
      const v = parsed.data;
      await db.query("SELECT beauty.owner_decide_application($1,$2,$3,$4)", [
        v.id,
        v.decision,
        v.reason,
        v.revision,
      ]);
    };
    if (adminDelegationReady())
      await withAdminCapability(
        "applications.view",
        parsed.data.reason,
        false,
        work,
      );
    else await withOwner(work);
    scheduleNotificationDelivery();
    return json({ saved: true });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      if (error.code === "40001")
        return json({ error: { code: "REVISION_CONFLICT" } }, 409);
      if (error.code === "22023")
        return json({ error: { code: "INVALID_REQUEST" } }, 400);
    }
    return apiError(error);
  }
}
