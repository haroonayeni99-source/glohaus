import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
export async function GET() {
  try {
    if (!adminDelegationReady()) throw new AccessError("FORBIDDEN", 403);
    return json(
      await withAdminCapability(
        "applications.view",
        undefined,
        false,
        async (db) =>
          (await db.query("SELECT beauty.admin_application_overview() AS data"))
            .rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
