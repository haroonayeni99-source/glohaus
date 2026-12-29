import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { withOwner } from "@/modules/admin/repository";
import type { SqlClient } from "@/modules/accounts/repository";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { academyReviewAction } from "@/modules/academy/reviews";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (process.env.ACADEMY_LEARNER_REVIEWS_ENABLED !== "true")
      throw new AccessError("FORBIDDEN", 403);
    const parsed = academyReviewAction.safeParse(
      await smallJson(request, 8192),
    );
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const save = async (db: SqlClient) => {
      if (parsed.data.action === "reportReview") {
        await db.query("SELECT beauty.report_academy_review($1,$2)", [
          parsed.data.review_id,
          parsed.data.reason,
        ]);
        return;
      }
      await db.query("SELECT beauty.academy_review_action($1::jsonb)", [
        JSON.stringify(parsed.data),
      ]);
    };
    if (parsed.data.action === "moderateReview") await withOwner(save);
    else await withAccount(undefined, save);
    if (parsed.data.action === "reportReview") scheduleNotificationDelivery();
    return json({ saved: true });
  } catch (e) {
    if (e instanceof Error && e.message === "SUPPORT_RATE_LIMIT")
      return json({ error: { code: "RATE_LIMITED" } }, 429);
    return apiError(e);
  }
}
