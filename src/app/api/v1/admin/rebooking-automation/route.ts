import { withOwner } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  ownerReminderChange,
  requireRebookingControls,
} from "@/modules/notifications/rebooking-controls";
export async function GET() {
  try {
    requireRebookingControls();
    return json(
      await withOwner(
        async (db) =>
          (await db.query("SELECT beauty.owner_rebooking_automation() AS data"))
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
    const p = ownerReminderChange.safeParse(await smallJson(request, 4096));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withOwner((db) =>
      db.query("SELECT beauty.owner_set_rebooking_automation($1,$2,$3,$4)", [
        p.data.enabled,
        p.data.dailyCap,
        p.data.monthlyCap,
        p.data.reason,
      ]),
    );
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
