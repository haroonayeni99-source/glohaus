import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
import type { OwnerControls } from "@/modules/admin/repository";
import {
  matchesActivity,
  safeActivity,
  type Activity,
  type ActivityPage,
  type ActivityQuery,
} from "./domain";
export async function ownerActivity(
  db: SqlClient,
  q: ActivityQuery,
): Promise<ActivityPage> {
  const ready = (
    await db.query<{ ready: boolean }>(
      "SELECT to_regprocedure('beauty.owner_activity_page(jsonb)') IS NOT NULL AS ready",
    )
  ).rows[0]?.ready;
  if (ready) {
    const page = (
      await db.query<{ data: ActivityPage }>(
        "SELECT beauty.owner_activity_page($1::jsonb) AS data",
        [JSON.stringify(q)],
      )
    ).rows[0].data;
    return { ...page, items: page.items.map(safeActivity) };
  }
  // Existing, already-protected production projection. Never mislabel its
  // fixed 100-row window as the full audit log or filter it before disclosing scope.
  const raw = (
    await db.query<{ data: OwnerControls }>(
      "SELECT beauty.owner_staff_overview() AS data",
    )
  ).rows[0].data;
  const names = new Map(raw.staff.map((s) => [s.id, s.display_name]));
  const rows: Activity[] = raw.audit.map((a) => ({
    id: "legacy:" + a.id,
    source: "legacy",
    actorId: a.actor_user_id,
    actorName: a.actor_user_id ? (names.get(a.actor_user_id) ?? null) : null,
    actorRole: a.actor_role,
    action: a.action,
    targetType: a.target_type,
    targetId: a.target_id,
    reason: a.reason,
    at: a.created_at,
    amountPence: null,
    previous: null,
    updated: null,
  }));
  return {
    items: rows.filter((r) => matchesActivity(r, q)),
    completeHistory: false,
    hasMore: false,
    next: null,
  };
}
