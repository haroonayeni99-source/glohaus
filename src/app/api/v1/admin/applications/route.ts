import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { withOwner } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { decisionInput } from "@/modules/applications/domain";
import { AccessError } from "@/modules/accounts/domain";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = decisionInput.safeParse(await smallJson(request, 8192));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    await withOwner(async (db) => {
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
    });
    scheduleNotificationDelivery();
    return json({ saved: true });
  } catch (error) {
    return apiError(error);
  }
}
