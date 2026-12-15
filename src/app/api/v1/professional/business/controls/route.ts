import { withAccount } from "@/lib/api-account";
import { assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  requireBusinessSuite,
  knownClient,
} from "@/modules/professional-business/repository";
import {
  trustSettingsSchema,
  trustedClientSchema,
} from "@/modules/professional-business/final-domain";
import { capabilityError } from "@/modules/professional-business/final-http";
export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const p = trustSettingsSchema.safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      const pro = a.professionalId!;
      requireBusinessSuite(pro);
      await db.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('policies:'||$1,0))",
        [pro],
      );
      await db.query(
        "INSERT INTO beauty.professional_trust_settings(professional_id,enabled,minimum_completed,maximum_price_pence) VALUES($1,$2,$3,$4) ON CONFLICT(professional_id) DO UPDATE SET enabled=excluded.enabled,minimum_completed=excluded.minimum_completed,maximum_price_pence=excluded.maximum_price_pence",
        [
          pro,
          p.data.enabled,
          p.data.minimumCompleted,
          p.data.maximumPricePence,
        ],
      );
    });
    return json({ saved: true });
  } catch (e) {
    return capabilityError(e);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const p = trustedClientSchema.safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      const pro = a.professionalId!;
      requireBusinessSuite(pro);
      await knownClient(db, pro, p.data.customerId);
      await db.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('policies:'||$1,0))",
        [pro],
      );
      await db.query(
        "INSERT INTO beauty.professional_trusted_clients(professional_id,customer_id,enabled,expires_at) VALUES($1,$2,$3,now()+$4*interval '1 day') ON CONFLICT(professional_id,customer_id) DO UPDATE SET enabled=excluded.enabled,expires_at=excluded.expires_at,updated_at=clock_timestamp()",
        [pro, p.data.customerId, p.data.enabled, p.data.validDays],
      );
    });
    return json({ saved: true });
  } catch (e) {
    return capabilityError(e);
  }
}
