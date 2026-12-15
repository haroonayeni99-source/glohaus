import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import { waitingSettingsSchema } from "@/modules/professional-business/operations-domain";
export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const p = waitingSettingsSchema.safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      await db.query(
        "INSERT INTO beauty.professional_waitlist_settings(professional_id,mode,offer_minutes,reservation_minutes) VALUES($1,$2,$3,coalesce($4,5)) ON CONFLICT(professional_id) DO UPDATE SET mode=excluded.mode,offer_minutes=excluded.offer_minutes,reservation_minutes=coalesce($4,beauty.professional_waitlist_settings.reservation_minutes)",
        [a.professionalId, p.data.mode, p.data.offerMinutes,p.data.reservationMinutes??null],
      );
    });
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const p = z
      .object({
        requestId: z.uuid(),
        startsAt: z.iso.datetime({ offset: true }),
      })
      .strict()
      .safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    const data = await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      return (
        await db.query("SELECT beauty.offer_my_waitlist_slot($1,$2) AS id", [
          p.data.requestId,
          p.data.startsAt,
        ])
      ).rows[0];
    });
    return json({ saved: true, ...data });
  } catch (e) {
    return apiError(e);
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const p = z
      .object({ id: z.uuid() })
      .strict()
      .safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      await db.query("SELECT beauty.close_my_waitlist_request($1)", [
        p.data.id,
      ]);
    });
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
