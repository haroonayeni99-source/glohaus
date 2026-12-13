import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { waitingSchema } from "@/modules/professional-business/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = waitingSchema.safeParse(await smallJson(request, 4000));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    const id = await withAccount("customer", async (db) => {
      const service = (
        await db.query<{ professional_id: string }>(
          "SELECT professional_id FROM beauty.public_services WHERE id=$1",
          [input.data.serviceId],
        )
      ).rows[0];
      if (!service) throw new AccessError("INVALID_REQUEST", 400);
      requireBusinessSuite(service.professional_id);
      return (
        await db.query<{ id: string }>(
          "SELECT beauty.join_waitlist($1,$2,$3,$4,$5) AS id",
          [
            input.data.serviceId,
            input.data.fromDate,
            input.data.untilDate,
            input.data.startMinute,
            input.data.endMinute,
          ],
        )
      ).rows[0].id;
    });
    return json({ id, saved: true });
  } catch (error) {
    return apiError(error);
  }
}
export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const input = z
      .object({ id: z.uuid() })
      .strict()
      .safeParse(await smallJson(request, 1000));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("customer", (db) =>
      db.query("SELECT beauty.withdraw_waitlist($1)", [input.data.id]),
    );
    return json({ saved: true });
  } catch (error) {
    return apiError(error);
  }
}
