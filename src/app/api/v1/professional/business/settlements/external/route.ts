import { withAccount } from "@/lib/api-account";
import { assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import { externalReceiptSchema } from "@/modules/professional-business/final-domain";
import { capabilityError } from "@/modules/professional-business/final-http";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const p = externalReceiptSchema.safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      await db.query(
        "SELECT beauty.record_my_external_receipt($1,$2,$3,$4,$5,$6,$7)",
        [
          p.data.id,
          p.data.amountPence,
          p.data.method,
          p.data.receivedOn,
          p.data.note,
          p.data.description,
          p.data.contactId ?? null,
        ],
      );
    });
    return json({ saved: true });
  } catch (e) {
    return capabilityError(e);
  }
}
