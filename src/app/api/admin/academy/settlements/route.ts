import { z } from "zod";
import { withOwner } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import {
  academyProcessor,
  settleAcademy,
  type Settlement,
} from "@/modules/academy/payments";
import { AccessError } from "@/modules/accounts/domain";
export const maxDuration = 60;
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = z
      .object({
        bookingId: z.string().uuid(),
        action: z.enum(["refund", "payout"]),
      })
      .strict()
      .safeParse(await smallJson(request, 1024));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    const { bookingId, action } = input.data;
    const client = academyProcessor();
    const plan = await withOwner(
      async (db) =>
        (
          await db.query<{ plan: Settlement }>(
            action === "refund" ? "SELECT beauty.academy_prepare_refunds($1) AS plan" : "SELECT beauty.academy_settlement($1,$2) AS plan",
            action === "refund" ? [bookingId] : [bookingId, action],
          )
        ).rows[0].plan,
    );
    await settleAcademy(client, bookingId, action, plan);
    return json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
