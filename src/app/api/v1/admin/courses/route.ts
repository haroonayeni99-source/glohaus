import { z } from "zod";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { releaseAvailable } from "@/modules/release-control/server";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
export async function GET() {
  try {
    if (!adminDelegationReady()) throw new AccessError("FORBIDDEN", 403);
    return json(
      await withAdminCapability(
        "courses.manage",
        undefined,
        false,
        async (db) =>
          (await db.query("SELECT beauty.admin_course_overview() AS data"))
            .rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!adminDelegationReady() || !(await releaseAvailable("academy")))
      throw new AccessError("FORBIDDEN", 403);
    const input = z
      .object({
        id: z.uuid(),
        revision: z.number().int().positive(),
        reason: z.string().trim().min(10).max(500),
        checks: z.literal(true),
      })
      .strict()
      .safeParse(await smallJson(request, 4096));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    const partners = await releaseAvailable("academy-partnerships");
    await withAdminCapability(
      "courses.manage",
      input.data.reason,
      true,
      async (db) => {
        await db.query("SELECT beauty.academy_manage($1::jsonb,$2,false)", [
          JSON.stringify({ ...input.data, action: "publish" }),
          partners,
        ]);
      },
    );
    return json({ saved: true });
  } catch (e) {
    if (
      typeof e === "object" &&
      e !== null &&
      "code" in e &&
      ["22023", "40001"].includes(String(e.code))
    )
      return json({ error: { code: "PUBLICATION_REQUIREMENTS" } }, 409);
    return apiError(e);
  }
}
