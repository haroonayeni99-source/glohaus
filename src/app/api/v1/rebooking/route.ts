import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const p = z
      .object({
        professionalId: z.uuid(),
        enabled: z.boolean(),
        intervalDays: z.union([
          z.literal(14),
          z.literal(28),
          z.literal(42),
          z.literal(56),
          z.literal(84),
        ]),
      })
      .strict()
      .safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("customer", async (db) => {
      if (p.data.enabled) requireBusinessSuite(p.data.professionalId);
      await db.query("SELECT beauty.set_my_rebooking_preference($1,$2,$3)", [
        p.data.professionalId,
        p.data.enabled,
        p.data.intervalDays,
      ]);
    });
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
