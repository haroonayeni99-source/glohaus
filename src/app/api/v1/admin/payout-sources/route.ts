import { withOwner } from "@/modules/admin/repository";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
export async function GET() {
  try {
    if (process.env.PAYOUT_SOURCE_ALLOCATION_ENABLED !== "true")
      throw new AccessError("UNAVAILABLE", 404);
    return json(
      await withOwner(
        async (db) =>
          (
            await db.query<{ data: unknown }>(
              "SELECT beauty.owner_payout_source_reconciliation() AS data",
            )
          ).rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
