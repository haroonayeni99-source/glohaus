import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
import { businessReport } from "./reports";
export async function workspaceOverview(
  db: SqlClient,
  pro: string,
  from: string,
  to: string,
) {
  const report = await businessReport(db, pro, from, to);
  // Reuse the owner-checked statement procedure; the application has no direct
  // grant to the financial quote table, and does not need one for this summary.
  const collectedDepositsPence = report.statement.bookings
    .filter(
      (b) =>
        ["confirmed", "completed", "no_show"].includes(String(b.status)) &&
        Number(b.depositPence) < Number(b.serviceValuePence) &&
        Number(b.customerTotalPence) > 0 &&
        Number(b.capturedPence) >= Number(b.customerTotalPence) &&
        Number(b.refundedPence) === 0,
    )
    .reduce(
      (sum, b) =>
        sum +
        Math.min(
          Number(b.depositPence),
          Math.max(0, Number(b.capturedPence) - Number(b.customerFeePence)),
        ),
      0,
    );
  const records = (
    await db.query<{ waiting_requests: number }>(
      "SELECT count(*)::integer AS waiting_requests FROM beauty.waitlist_requests WHERE professional_id=$1 AND status='waiting' AND until_date>=(now() AT TIME ZONE 'Europe/London')::date",
      [pro],
    )
  ).rows[0];
  return {
    report,
    collectedDepositsPence,
    waitingRequests: records.waiting_requests,
  };
}
export type WorkspaceOverview = Awaited<ReturnType<typeof workspaceOverview>>;
