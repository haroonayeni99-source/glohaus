import { withAccount } from "@/lib/api-account";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { withOwner, withAdminCapability } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { certificateAction } from "@/modules/academy/certificates";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (process.env.ACADEMY_CERTIFICATES_ENABLED !== "true")
      throw new AccessError("FORBIDDEN", 403);
    const parsed = certificateAction.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const p = parsed.data;
    if (p.action === "revoke") {
      const work = async (
        db: import("@/modules/accounts/repository").SqlClient,
      ) => {
        await db.query(
          "SELECT beauty.owner_revoke_academy_certificate($1,$2)",
          [p.id, p.reason],
        );
      };
      if (adminDelegationReady())
        await withAdminCapability("certificates.review", p.reason, true, work);
      else await withOwner(work);
      return json({ saved: true });
    }
    const id = await withAccount(
      undefined,
      async (db) =>
        (
          await db.query<{ id: string }>(
            "SELECT beauty.academy_issue_certificate($1) AS id",
            [p.booking_id],
          )
        ).rows[0].id,
    );
    return json({ id });
  } catch (e) {
    if (
      typeof e === "object" &&
      e !== null &&
      "code" in e &&
      e.code === "42501"
    )
      return json({ error: { code: "CERTIFICATE_NOT_AVAILABLE" } }, 403);
    return apiError(e);
  }
}
