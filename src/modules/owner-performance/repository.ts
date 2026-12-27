import "server-only";
import { z } from "zod";
import type { SqlClient } from "@/modules/accounts/repository";
export const performanceQuery = z
  .object({
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    actor: z.uuid().optional(),
  })
  .strict()
  .refine(
    (v) =>
      !v.from ||
      !v.to ||
      (Date.parse(v.to) >= Date.parse(v.from) &&
        Date.parse(v.to) - Date.parse(v.from) <= 366 * 86400000),
  );
export type PerformanceReport = {
  from: string;
  to: string;
  workers: {
    id: string;
    display_name: string;
    recorded_events: number;
    approvals: number;
    declines: number;
    information_requests: number;
    administrative_failures?: number;
    access_denials?: number;
    first_replies: number;
    mean_first_reply_seconds: number | null;
    first_replies_after_due: number;
    mean_application_response_seconds: number | null;
    cases_resolved: number;
    authorised_refund_pence: number;
  }[];
  execution: {
    observed_succeeded: number;
    observed_succeeded_pence: number;
    observed_failed: number;
  };
  limitations: string[];
};
export async function ownerPerformance(
  db: SqlClient,
  query: z.infer<typeof performanceQuery>,
): Promise<PerformanceReport | null> {
  const ready = (
    await db.query<{ ready: boolean }>(
      "SELECT to_regprocedure('beauty.owner_admin_performance(jsonb)') IS NOT NULL AS ready",
    )
  ).rows[0]?.ready;
  if (!ready) return null;
  return (
    await db.query<{ data: PerformanceReport }>(
      "SELECT beauty.owner_admin_performance($1::jsonb) AS data",
      [JSON.stringify(query)],
    )
  ).rows[0].data;
}
