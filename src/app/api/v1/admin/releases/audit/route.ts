import { withOwner } from "@/modules/admin/repository";
import { apiError, json } from "@/lib/http";
export async function GET(request: Request) {
  try {
    const before = new URL(request.url).searchParams.get("before");
    if (!before || !/^\d{1,18}$/.test(before))
      return json({ error: { code: "INVALID_REQUEST" } }, 400);
    return json(
      await withOwner(
        async (db) =>
          (
            await db.query<{ audit: unknown }>(
              "SELECT beauty.owner_release_audit_page($1::bigint) AS audit",
              [before],
            )
          ).rows[0],
      ),
    );
  } catch (error) {
    return apiError(error);
  }
}
