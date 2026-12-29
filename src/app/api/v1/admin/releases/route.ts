import { z } from "zod";
import { withOwner } from "@/modules/admin/repository";
import { releaseCatalogue } from "@/modules/release-control/catalogue";
import { releaseModes } from "@/modules/release-control/policy";
import { AccessError } from "@/modules/accounts/domain";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
const input = z
  .object({
    feature: z
      .string()
      .refine((id) => releaseCatalogue.some((f) => f.id === id)),
    mode: z.enum(releaseModes),
    revision: z.number().int().nonnegative(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export async function GET() {
  try {
    return json(
      await withOwner(
        async (db) =>
          (
            await db.query<{ data: unknown }>(
              "SELECT beauty.owner_release_overview() AS data",
            )
          ).rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = input.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const p = parsed.data;
    // No enforcement is activated by this preparatory API; fail closed until integration is complete.
    if (process.env.OWNER_RELEASE_CONTROLS_ENABLED !== "true")
      throw new AccessError("UNAVAILABLE", 409);
    const revision = await withOwner(
      async (db) =>
        (
          await db.query<{ revision: number }>(
            "SELECT beauty.owner_set_release_mode($1,$2,$3,$4) AS revision",
            [p.feature, p.mode, p.revision, p.reason],
          )
        ).rows[0].revision,
    );
    return json({ revision });
  } catch (e) {
    if (e instanceof Error && e.message.includes("REVISION_CONFLICT"))
      return json({ error: { code: "REVISION_CONFLICT" } }, 409);
    return apiError(e);
  }
}
