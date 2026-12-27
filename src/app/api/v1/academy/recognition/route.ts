import { withAccount } from "@/lib/api-account";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { withOwner, withAdminCapability } from "@/modules/admin/repository";
import type { SqlClient } from "@/modules/accounts/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { recognitionAction } from "@/modules/academy/recognition";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (process.env.ACADEMY_COURSE_RECOGNITION_ENABLED !== "true")
      throw new AccessError("FORBIDDEN", 403);
    const parsed = recognitionAction.safeParse(await smallJson(request, 12000));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const save = async (db: SqlClient) => {
      await db.query("SELECT beauty.academy_recognition_action($1::jsonb)", [
        JSON.stringify(parsed.data),
      ]);
    };
    if (parsed.data.action === "decideRecognition") {
      if (adminDelegationReady())
        await withAdminCapability(
          "certificates.review",
          parsed.data.reason,
          true,
          save,
        );
      else await withOwner(save);
    } else await withAccount("professional", save);
    return json({ saved: true });
  } catch (e) {
    if (typeof e === "object" && e !== null && "code" in e) {
      if (e.code === "40001")
        return json({ error: { code: "REVISION_CONFLICT" } }, 409);
      if (e.code === "22023")
        return json({ error: { code: "INVALID_REQUEST" } }, 400);
    }
    return apiError(e);
  }
}
