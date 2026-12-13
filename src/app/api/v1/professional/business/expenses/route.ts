import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { expenseSchema } from "@/modules/professional-business/domain";
import {
  requireBusinessSuite,
  addExpense,
} from "@/modules/professional-business/repository";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = expenseSchema.safeParse(await smallJson(request, 4000));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAccount("professional", async (db, a) => {
        requireBusinessSuite(a.professionalId!);
        return addExpense(db, a.professionalId!, input.data);
      }),
    );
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
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      const r = await db.query(
        "UPDATE beauty.professional_expenses SET voided=true WHERE id=$1 AND professional_id=$2 RETURNING id",
        [input.data.id, a.professionalId],
      );
      if (!r.rows.length) throw new AccessError("FORBIDDEN", 403);
    });
    return json({ saved: true });
  } catch (error) {
    return apiError(error);
  }
}
