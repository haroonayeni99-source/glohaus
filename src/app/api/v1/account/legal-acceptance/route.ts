import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  legalAcceptanceEnabled,
  legalAcceptanceSchema,
} from "@/modules/legal/acceptance";
import { policyVersion } from "@/modules/legal/identity";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!legalAcceptanceEnabled()) throw new AccessError("UNAVAILABLE", 503);
    const parsed = legalAcceptanceSchema.safeParse(
      await smallJson(request, 2048),
    );
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const input = parsed.data;
    await withAccount(
      input.document === "terms" ? undefined : "professional",
      async (db, a) => {
        await db.query(
          "INSERT INTO beauty.legal_acceptances(user_id,document,version,adult_confirmed) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
          [a.id, input.document, policyVersion, input.adultConfirmed === true],
        );
      },
    );
    return json({ accepted: true, version: policyVersion });
  } catch (error) {
    return apiError(error);
  }
}
