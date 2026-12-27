import { withOwner } from "@/modules/admin/repository";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { activityQuery } from "@/modules/owner-activity/domain";
import { ownerActivity } from "@/modules/owner-activity/repository";
export async function GET(request: Request) {
  try {
    const q = activityQuery.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!q.success) throw new AccessError("INVALID_REQUEST", 400);
    return json(await withOwner((db) => ownerActivity(db, q.data)));
  } catch (e) {
    return apiError(e);
  }
}
