import { z } from "zod";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!adminDelegationReady()) throw new AccessError("FORBIDDEN", 403);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success)
      throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAdminCapability(
        "applications.view",
        undefined,
        false,
        async (db) =>
          (
            await db.query("SELECT beauty.admin_application_case($1) AS data", [
              id,
            ])
          ).rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
