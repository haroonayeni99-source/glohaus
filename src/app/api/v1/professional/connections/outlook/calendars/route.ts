import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { AccessError } from "@/modules/accounts/domain";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import {
  freshTokens,
  providerReady,
  type Tokens,
} from "@/modules/business-tools/oauth";
import { seal, unseal } from "@/modules/business-tools/secrets";
import { outlookCalendars } from "@/modules/business-tools/outlook-calendar";
import { syncProfessional } from "@/modules/business-tools/repository";

import {
  selectionInput,
  validateSelection,
} from "@/modules/business-tools/calendar-selection";
export const maxDuration = 60;
async function load(id: string) {
  return withAccount("professional", async (db, account) => {
    if (!providerReady("outlook", account.professionalId!))
      throw new AccessError("UNAVAILABLE", 409);
    const row = (
      await db.query<{ secret_ciphertext: string; export_bookings: boolean }>(
        "SELECT secret_ciphertext,export_bookings FROM beauty.business_connections WHERE id=$1 AND professional_id=$2 AND provider='outlook' AND status<>'disconnected' AND (lease_until IS NULL OR lease_until<now()) FOR UPDATE",
        [id, account.professionalId],
      )
    ).rows[0];
    if (!row) throw new AccessError("FORBIDDEN", 404);
    const original = unseal<Tokens>(
      row.secret_ciphertext,
      `${account.professionalId}:outlook`,
    );
    if (!original.outlook) throw new AccessError("INVALID_REQUEST", 409);
    const tokens = await freshTokens(
      "outlook",
      original,
      account.professionalId!,
    );
    // Save rotated credentials with a compare-and-swap before doing further I/O.
    const cipher = seal(tokens, `${account.professionalId}:outlook`);
    const updated = await db.query(
      "UPDATE beauty.business_connections SET secret_ciphertext=$2 WHERE id=$1 AND secret_ciphertext=$3 AND status<>'disconnected' AND (lease_until IS NULL OR lease_until<now()) RETURNING id",
      [id, cipher, row.secret_ciphertext],
    );
    if (!updated.rows.length) throw new AccessError("INVALID_REQUEST", 409);
    return { tokens, cipher, account };
  });
}
export async function GET(request: Request) {
  try {
    const parsed = z
      .uuid()
      .safeParse(new URL(request.url).searchParams.get("id"));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const id = parsed.data;
    const { tokens } = await load(id);
    return json({
      calendars: await outlookCalendars(tokens, true),
      availabilityIds: tokens.outlook?.availabilityIds,
      selected: tokens.outlook?.calendarId || null,
    });
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const parsed = selectionInput.safeParse(await smallJson(request, 8192));
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const { id, calendarId } = parsed.data;
    const { tokens, cipher, account } = await load(id);
    const choices = await outlookCalendars(tokens, true);
    const availabilityIds =
      parsed.data.availabilityIds ?? tokens.outlook?.availabilityIds ?? [];
    const selected = validateSelection(choices, calendarId, availabilityIds);
    // Once chosen, a target is immutable: existing export IDs must never be applied to another calendar.
    if (tokens.outlook?.calendarId && tokens.outlook.calendarId !== calendarId)
      throw new AccessError("INVALID_REQUEST", 409);
    await withAccount("professional", async (db, current) => {
      if (current.professionalId !== account.professionalId)
        throw new AccessError("FORBIDDEN", 403);
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        account.professionalId,
      ]);
      const mappings = await db.query(
        "SELECT 1 FROM beauty.calendar_exports WHERE connection_id=$1 LIMIT 1",
        [id],
      );
      if (!tokens.outlook?.calendarId && mappings.rows.length)
        throw new AccessError("INVALID_REQUEST", 409);
      const next = {
        ...tokens,
        outlook: {
          ...tokens.outlook!,
          calendarId,
          availabilityIds,
          calendarName: selected.summary,
          timeZone: selected.timeZone,
        },
        watch: tokens.outlook?.calendarId ? tokens.watch : undefined,
      };
      const updated = await db.query(
        "UPDATE beauty.business_connections SET secret_ciphertext=$2,status='pending',last_error=NULL,next_sync_at=now(),last_success_at=NULL WHERE id=$1 AND professional_id=$3 AND secret_ciphertext=$4 AND status<>'disconnected' AND (lease_until IS NULL OR lease_until<now()) RETURNING id",
        [
          id,
          seal(next, `${account.professionalId}:outlook`),
          account.professionalId,
          cipher,
        ],
      );
      if (!updated.rows.length) throw new AccessError("INVALID_REQUEST", 409);
    });
    return json({
      saved: true,
      ...(await syncProfessional(account.authId, account.professionalId!, id)),
    });
  } catch (error) {
    return apiError(error);
  }
}
