import { z } from "zod";
export const activityQuery = z
  .object({
    q: z.string().trim().max(200).default(""),
    actor: z.string().uuid().optional(),
    action: z.string().trim().max(100).optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    before: z.iso.datetime({ offset: true }).optional(),
    cursor: z.string().max(150).optional(),
  })
  .strict()
  .refine(
    (v) => !v.from || !v.to || Date.parse(v.from) <= Date.parse(v.to),
    "Date range is reversed",
  );
export type ActivityQuery = z.infer<typeof activityQuery>;
export type Activity = {
  id: string;
  source: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  reason: string | null;
  at: string;
  amountPence: number | null;
  previous: Record<string, unknown> | null;
  updated: Record<string, unknown> | null;
};
export type ActivityPage = {
  items: Activity[];
  completeHistory: boolean;
  hasMore: boolean;
  next: { before: string; cursor: string } | null;
};
const publicStateKeys = [
  "status",
  "enabled",
  "permissions",
  "revision",
  "verification",
  "standing",
  "identity",
  "business",
  "professional",
  "mode",
  "role",
  "transactionPence",
  "adminDayPence",
];
export function safeState(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([k, v]) =>
        publicStateKeys.includes(k) &&
        (typeof v === "string" ||
          typeof v === "boolean" ||
          typeof v === "number" ||
          (Array.isArray(v) && v.every((x) => typeof x === "string"))),
    ),
  );
}
export function safeActivity(row: Activity): Activity {
  return {
    ...row,
    previous: safeState(row.previous),
    updated: safeState(row.updated),
  };
}
export function matchesActivity(row: Activity, q: ActivityQuery) {
  const time = Date.parse(row.at);
  return (
    (!q.actor || row.actorId === q.actor) &&
    (!q.action || row.action === q.action) &&
    (!q.from || time >= Date.parse(q.from)) &&
    (!q.to || time <= Date.parse(q.to)) &&
    (!q.q ||
      [row.id, row.action, row.actorName, row.actorId, row.targetId, row.reason]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q.q.toLowerCase())))
  );
}
export function activityWorkload(rows: Activity[]) {
  const groups = new Map<
    string,
    {
      actorId: string;
      actorName: string;
      actions: number;
      approvals: number;
      declines: number;
      informationRequests: number;
      refundAuthorisations: number;
      refundAuthorisedPence: number;
      casesResolved: number;
      suspensions: number;
    }
  >();
  for (const r of rows) {
    if (!r.actorId) continue;
    let item = groups.get(r.actorId);
    if (!item) {
      item = {
        actorId: r.actorId,
        actorName: r.actorName ?? r.actorId,
        actions: 0,
        approvals: 0,
        declines: 0,
        informationRequests: 0,
        refundAuthorisations: 0,
        refundAuthorisedPence: 0,
        casesResolved: 0,
        suspensions: 0,
      };
      groups.set(r.actorId, item);
    }
    item.actions++;
    if (r.action === "application.approved") item.approvals++;
    if (r.action === "application.declined") item.declines++;
    if (r.action === "application.awaiting_information")
      item.informationRequests++;
    if (r.action === "refund.authorised") {
      item.refundAuthorisations++;
      item.refundAuthorisedPence += r.amountPence ?? 0;
    }
    if (r.action === "safety_report.resolved") item.casesResolved++;
    if (r.action === "application.suspended") item.suspensions++;
  }
  return [...groups.values()].sort((a, b) =>
    a.actorName.localeCompare(b.actorName),
  );
}
