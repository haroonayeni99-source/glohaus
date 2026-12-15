import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import { recordedPaymentSchema } from "@/modules/professional-business/final-domain";
import { capabilityError } from "@/modules/professional-business/final-http";
import { bookingSettlement } from "@/modules/professional-business/final-repository";
export async function GET(request: Request) {
  try {
    const p = z
      .uuid()
      .safeParse(new URL(request.url).searchParams.get("bookingId"));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAccount("professional", async (db, a) => {
        requireBusinessSuite(a.professionalId!);
        return bookingSettlement(db, p.data);
      }),
    );
  } catch (e) {
    return capabilityError(e);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const p = recordedPaymentSchema.safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      await db.query(
        "SELECT beauty.record_my_offplatform_payment($1,$2,$3,$4,$5,$6,$7)",
        [
          p.data.id,
          p.data.bookingId,
          p.data.amountPence,
          p.data.method,
          p.data.receivedOn,
          p.data.note,
          p.data.applyToBalance,
        ],
      );
    });
    return json({ saved: true });
  } catch (e) {
    return capabilityError(e);
  }
}
export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const p = z
      .object({ id: z.uuid(), reason: z.string().trim().min(1).max(300) })
      .strict()
      .safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      await db.query("SELECT beauty.void_my_offplatform_payment($1,$2)", [
        p.data.id,
        p.data.reason,
      ]);
    });
    return json({ saved: true });
  } catch (e) {
    return capabilityError(e);
  }
}
