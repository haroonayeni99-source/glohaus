import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { withOwner } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import type { SqlClient } from "@/modules/accounts/repository";
const intake = z
  .object({
    kind: z.enum(["booking", "order"]),
    originalId: z.string().uuid(),
    reason: z.string().trim().min(10).max(2000),
  })
  .strict();
const release = z
  .object({
    id: z.string().uuid(),
    reason: z.string().trim().min(10).max(2000),
  })
  .strict();
function ready() {
  if (
    process.env.RESOLUTION_CENTRE_ENABLED !== "true" ||
    process.env.MARKETPLACE_COMPLAINT_HOLDS_ENABLED !== "true"
  )
    throw new AccessError("UNAVAILABLE", 404);
}
export async function GET(request: Request) {
  try {
    ready();
    const owner = new URL(request.url).searchParams.get("owner") === "1";
    const load = async (db: SqlClient) =>
      (
        await db.query<{ data: unknown }>(
          "SELECT beauty.payment_complaint_cases($1) AS data",
          [owner],
        )
      ).rows[0].data;
    return json(
      owner ? await withOwner(load) : await withAccount(undefined, load),
    );
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(request: Request) {
  try {
    ready();
    assertSameOrigin(request);
    const parsed = intake.safeParse(await smallJson(request, 12000));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAccount(
        undefined,
        async (db) =>
          (
            await db.query<{ data: unknown }>(
              "SELECT beauty.open_my_payment_complaint($1,$2,$3) AS data",
              [parsed.data.kind, parsed.data.originalId, parsed.data.reason],
            )
          ).rows[0].data,
      ),
    );
  } catch (error) {
    return apiError(error);
  }
}
export async function PATCH(request: Request) {
  try {
    ready();
    assertSameOrigin(request);
    const parsed = release.safeParse(await smallJson(request, 12000));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    await withOwner(async (db) => {
      await db.query("SELECT beauty.owner_release_payment_hold($1,$2)", [
        parsed.data.id,
        parsed.data.reason,
      ]);
    });
    return json({ status: "released" });
  } catch (error) {
    return apiError(error);
  }
}
