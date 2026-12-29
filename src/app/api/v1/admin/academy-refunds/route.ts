import { z } from "zod";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import {
  academyProcessor,
  settleAcademy,
  type Settlement,
} from "@/modules/academy/payments";
import { AccessError } from "@/modules/accounts/domain";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
const input = z
  .object({
    bookingId: z.uuid(),
    amountPence: z.number().int().positive().max(99999999),
    reason: z.string().trim().min(10).max(500),
  })
  .strict();
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (
      process.env.ADMIN_ACADEMY_REFUND_AUTHORITY_ENABLED !== "true" ||
      !adminDelegationReady()
    )
      throw new AccessError("FORBIDDEN", 403);
    const parsed = input.safeParse(await smallJson(request, 4096));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const client = academyProcessor(),
      v = parsed.data;
    const plan = await withAdminCapability(
      "refunds.authorise",
      v.reason,
      true,
      async (db) =>
        (
          await db.query<{ plan: Settlement }>(
            "SELECT beauty.academy_authorise_refund($1,$2,$3) AS plan",
            [v.bookingId, v.amountPence, v.reason],
          )
        ).rows[0].plan,
    );
    await settleAcademy(client, v.bookingId, "refund", plan);
    return json({ saved: true });
  } catch (e) {
    if (e instanceof Error && e.message === "OWNER_REFUND_APPROVAL_REQUIRED")
      return json({ error: { code: "OWNER_REFUND_APPROVAL_REQUIRED" } }, 409);
    return apiError(e);
  }
}
