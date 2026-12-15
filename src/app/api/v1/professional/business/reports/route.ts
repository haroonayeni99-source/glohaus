import { withAccount } from "@/lib/api-account";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import { csv, statementPeriod } from "@/modules/professional-business/domain";
import { businessReport } from "@/modules/professional-business/reports";
import { statementPdf } from "@/modules/professional-business/pdf-statement";
export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams,
      period = statementPeriod(q);
    if (!period) throw new AccessError("INVALID_REQUEST", 400);
    const r = await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      return businessReport(db, a.professionalId!, period.from, period.to);
    });
    const format = q.get("format");
    if (!format) return json(r);
    const name = `glohaus-business-${period.from}-${period.to}`;
    const rows: unknown[][] = [
      ["section", "metric", "value", "unit"],
      ...Object.entries(r.summary)
        .filter(([, v]) => typeof v !== "object")
        .map(([k, v]) => [
          "summary",
          k,
          v,
          k.endsWith("Pence") ? "pence" : "count_or_percent",
        ]),
      ...Object.entries(r.capacity).map(([k, v]) => [
        "observed_historical_capacity",
        k,
        v,
        k.endsWith("Minutes") ? "minutes" : "metadata_or_percent",
      ]),
      [
        "professional_recorded_receipts",
        "netReceivedPence",
        r.directPayments.receipts
          .filter((r) => !r.voided)
          .reduce((sum, r) => sum + Number(r.amount_pence), 0),
        "pence_not_stripe_verified",
      ],
      [
        "service_settlements",
        "knownOutstandingPence",
        r.directPayments.knownOutstandingPence,
        "pence",
      ],
      [
        "service_settlements",
        "unreconciledBookings",
        r.directPayments.unreconciledBookings,
        "bookings",
      ],
      ...r.directPayments.receipts.map((p) => [
        "professional_recorded_receipt",
        `${p.id} ${p.description || "Linked booking"} ${p.received_on} ${p.method} ${p.apply_to_balance ? "applied" : "unallocated"} ${p.voided ? "voided" : "active"}`,
        p.amount_pence,
        "pence_not_stripe_verified",
      ]),
      ...Object.entries(r.policyProtection).map(([k, v]) => [
        "reviewed_policy_protection",
        k,
        v,
        k.endsWith("Pence") ? "pence" : "bookings",
      ]),
      ...Object.entries(r.retention).map(([k, v]) => [
        "qualified_retention",
        k,
        v,
        "clients",
      ]),
      ...Object.entries(r.wallet)
        .filter(([, v]) => typeof v === "number")
        .map(([k, v]) => ["current_wallet", k, v, "pence"]),
      ["all_time_payouts", "totalPaidPence", r.payouts.totalPaidPence, "pence"],
      ...r.serviceEarnings.map((s) => [
        "service_journal_proceeds",
        s.service,
        s.recordedProceedsPence,
        "pence",
      ]),
      ...r.serviceEarnings.map((s) => [
        "service_professional_recorded_receipts",
        s.service,
        s.professionallyRecordedReceiptsPence,
        "pence_not_stripe_verified",
      ]),
      ...r.summary.services.map((s) => [
        "completed_service",
        s.service_name,
        s.completed_service_value_pence,
        "pence",
      ]),
      ...r.summary.times.map((t) => [
        "busy_time",
        `${t.weekday} ${t.hour}:00 London`,
        t.appointments,
        "appointments",
      ]),
      ...r.summary.sources.map((s) => [
        "consented_source",
        s.channel,
        s.appointments,
        "appointments",
      ]),
      ...r.months.map((m) => [
        "month",
        m.month,
        m.capturedPence - m.refundedPence,
        "net_captured_pence",
      ]),
      ...r.months.map((m) => [
        "month_professional_recorded_receipts",
        m.month,
        m.professionallyRecordedReceiptsPence,
        "pence_received_dates_not_stripe_verified",
      ]),
      ...r.methodology.map((s) => ["methodology", s, "", ""]),
    ];
    if (format === "csv")
      return new Response(csv(rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${name}.csv"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    if (format !== "pdf") throw new AccessError("INVALID_REQUEST", 400);
    const lines = [
      `Period: ${period.from} to ${period.to} (London dates)`,
      ...rows.slice(1).map((row) => row.join(" | ")),
      "Appointment/payment records",
      ...r.statement.bookings.map(
        (b) =>
          `${b.id} | ${b.service} | ${b.status} | captured GBP ${(Number(b.capturedPence) / 100).toFixed(2)} | refunded GBP ${(Number(b.refundedPence) / 100).toFixed(2)}`,
      ),
      "This is a private bookkeeping report, not a VAT invoice or submitted tax return.",
    ];
    if (lines.length > 1500) throw new AccessError("INVALID_REQUEST", 400);
    return new Response(
      new Uint8Array(await statementPdf("Business statement", lines)),
      {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${name}.pdf"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (e) {
    return apiError(e);
  }
}
