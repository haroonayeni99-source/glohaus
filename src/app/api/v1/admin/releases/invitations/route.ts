import { z } from "zod";
import { withOwner } from "@/modules/admin/repository";
import { releaseCatalogue } from "@/modules/release-control/catalogue";
import { AccessError } from "@/modules/accounts/domain";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
const input = z
  .object({
    feature: z
      .string()
      .refine((id) => releaseCatalogue.some((f) => f.id === id)),
    userId: z.uuid(),
    expiresAt: z.iso.datetime().nullable(),
    revoke: z.boolean(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = input.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    if (process.env.OWNER_RELEASE_CONTROLS_ENABLED !== "true")
      throw new AccessError("UNAVAILABLE", 409);
    const p = parsed.data;
    await withOwner((db) =>
      db.query("SELECT beauty.owner_release_invitation($1,$2,$3,$4,$5)", [
        p.feature,
        p.userId,
        p.expiresAt,
        p.revoke,
        p.reason,
      ]),
    );
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
