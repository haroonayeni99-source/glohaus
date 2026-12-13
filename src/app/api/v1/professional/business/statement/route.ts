import { withAccount } from "@/lib/api-account";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { csv, statementPeriod } from "@/modules/professional-business/domain";
import {
  requireBusinessSuite,
  businessStatement,
} from "@/modules/professional-business/repository";
export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams,
      period = statementPeriod(query);
    if (!period) throw new AccessError("INVALID_REQUEST", 400);
    const data = await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      return businessStatement(db, a.professionalId!, period.from, period.to);
    });
    if (query.get("format") !== "csv") return json({ period, ...data });
    const rows: unknown[][] = [
      [
        "record_type",
        "record_id",
        "date",
        "description",
        "status_or_account",
        "amount_pence",
        "refunded_pence",
        "customer_fee_pence",
        "professional_fee_pence",
        "professional_processing_pence",
        "quoted_proceeds_pence",
        "currency",
      ],
    ];
    for (const b of data.bookings)
      rows.push([
        "appointment_payment_snapshot",
        b.id,
        b.startsAt,
        b.service,
        b.status,
        b.capturedPence,
        b.refundedPence,
        b.customerFeePence,
        b.professionalFeePence,
        b.processingCostPence,
        b.quotedProceedsPence,
        "GBP",
      ]);
    for (const l of data.ledger)
      rows.push([
        "wallet_journal_movement",
        l.id,
        l.recordedAt,
        l.kind,
        l.account,
        l.amountPence,
        "",
        "",
        "",
        "",
        "",
        "GBP",
      ]);
    for (const e of data.expenses)
      rows.push([
        "manual_expense",
        e.id,
        e.incurred_on,
        e.description,
        e.voided ? "voided" : e.category,
        e.amount_pence,
        "",
        "",
        "",
        "",
        "",
        "GBP",
      ]);
    return new Response(csv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="glohaus-records-${period.from}-${period.to}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
