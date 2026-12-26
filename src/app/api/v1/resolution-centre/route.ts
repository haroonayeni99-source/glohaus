import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { withAccount } from "@/lib/api-account";
import { withOwner } from "@/modules/admin/repository";
import { apiError, json, assertSameOrigin, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import type { SqlClient } from "@/modules/accounts/repository";
import {
  resolutionQuery,
  resolutionMessage,
  type ResolutionPage,
} from "@/modules/resolution-centre/domain";
export async function GET(request: Request) {
  try {
    if (process.env.RESOLUTION_CENTRE_ENABLED !== "true")
      throw new AccessError("UNAVAILABLE", 404);
    const input = resolutionQuery.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    const owner = input.data.owner === "1";
    const load = async (db: SqlClient) =>
      (
        await db.query<{ data: ResolutionPage }>(
          input.data.caseKey
            ? "SELECT beauty.marketplace_resolution_messages($1,$2) AS data"
            : "SELECT beauty.marketplace_resolution_overview($1,$2,$3) AS data",
          input.data.caseKey
            ? [input.data.caseKey, owner]
            : [owner, input.data.before ?? null, input.data.key ?? null],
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
    if (process.env.RESOLUTION_CENTRE_ENABLED !== "true")
      throw new AccessError("UNAVAILABLE", 404);
    assertSameOrigin(request);
    const input = resolutionMessage.safeParse(await smallJson(request, 12000));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    const save = async (db: SqlClient) =>
      (
        await db.query<{ id: string }>(
          "SELECT beauty.marketplace_resolution_message($1,$2,$3) AS id",
          [input.data.caseKey, input.data.body, input.data.requestEvidence],
        )
      ).rows[0];
    const result = input.data.requestEvidence
      ? await withOwner(save)
      : await withAccount(undefined, save);
    scheduleNotificationDelivery();
    return json(result);
  } catch (error) {
    return apiError(error);
  }
}
