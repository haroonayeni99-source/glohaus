import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import { capabilityError } from "@/modules/professional-business/final-http";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const p = z
      .object({ offerId: z.uuid() })
      .strict()
      .safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    const data = await withAccount("customer", async (db) => {
      const pro = (
        await db.query<{ professional_id: string }>(
          "SELECT w.professional_id FROM beauty.waitlist_offers f JOIN beauty.waitlist_requests w ON w.id=f.request_id WHERE f.id=$1",
          [p.data.offerId],
        )
      ).rows[0]?.professional_id;
      if (!pro) throw new AccessError("FORBIDDEN", 403);
      requireBusinessSuite(pro);
      return (
        await db.query<{ data: { id: string; expires_at: string } }>(
          "SELECT beauty.claim_my_waitlist_slot($1) AS data",
          [p.data.offerId],
        )
      ).rows[0].data;
    });
    return json(data);
  } catch (e) {
    return capabilityError(e);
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
    await withAccount("customer", async (db) => {
      const pro = (
        await db.query<{ professional_id: string }>(
          "SELECT professional_id FROM beauty.waitlist_slot_holds WHERE id=$1",
          [p.data.id],
        )
      ).rows[0]?.professional_id;
      if (!pro) throw new AccessError("FORBIDDEN", 403);

      await db.query("SELECT beauty.release_my_waitlist_slot($1)", [p.data.id]);
    });
    return json({ saved: true });
  } catch (e) {
    return capabilityError(e);
  }
}

export async function GET(request: Request) {
  try {
    const p = z
      .uuid()
      .safeParse(new URL(request.url).searchParams.get("offerId"));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAccount("customer", async (db, a) => ({
        hold:
          (
            await db.query<{ id: string; expires_at: string }>(
              "SELECT id,expires_at FROM beauty.waitlist_slot_holds WHERE offer_id=$1 AND customer_id=$2 AND status='held' AND expires_at>clock_timestamp() AND EXISTS(SELECT 1 FROM beauty.waitlist_offers f JOIN beauty.waitlist_requests w ON w.id=f.request_id WHERE f.id=offer_id AND w.status='waiting')",
              [p.data, a.id],
            )
          ).rows[0] || null,
      })),
    );
  } catch (e) {
    return capabilityError(e);
  }
}
