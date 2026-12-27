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
      await db.query("SELECT beauty.academy_review_action($1::jsonb)", [
        JSON.stringify(parsed.data),
      ]);
    };
    if (parsed.data.action === "moderateReview") await withOwner(save);
    else await withAccount(undefined, save);
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
