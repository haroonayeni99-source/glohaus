import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  professionalReminderChange,
  requireRebookingControls,
} from "@/modules/notifications/rebooking-controls";
export async function GET() {
  try {
    requireRebookingControls();
    return json(
      await withAccount(
        "professional",
        async (db) =>
          (await db.query("SELECT beauty.my_rebooking_automation() AS data"))
            .rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    requireRebookingControls();
    const p = professionalReminderChange.safeParse(
      await smallJson(request, 4096),
    );
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", (db) =>
      p.data.action === "settings"
        ? db.query("SELECT beauty.set_my_rebooking_automation($1,$2)", [
            p.data.paused,
            p.data.minimumDays,
          ])
        : db.query("SELECT beauty.set_my_rebooking_service_interval($1,$2)", [
            p.data.id,
            p.data.minimumDays,
          ]),
    );
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
