import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
import { businessStatement } from "./repository";
import { operationsAnalytics, customRetention } from "./operations-repository";
import {
  professionalWallet,
  professionalPayoutSummary,
} from "@/modules/finance/repository";
const n = (value: unknown) => Number(value || 0);
export async function businessReport(
  db: SqlClient,
  pro: string,
  from: string,
  to: string,
) {
  const statement = await businessStatement(db, pro, from, to),
    activity = await operationsAnalytics(db, pro, from, to);
  const retention = await customRetention(db, pro, from, to);
  const wallet = await professionalWallet(db),
    payouts = await professionalPayoutSummary(db);
  const earnedAccounts = new Set([
    "professional_pending",
    "professional_available",
    "professional_reserved",
    "professional_disputed",
  ]);
  const earnings = statement.ledger.filter(
    (l) =>
      ["payment", "proceeds_pending", "refund", "chargeback"].includes(
        String(l.kind),
      ) && earnedAccounts.has(String(l.account)),
  );
  const earningsPence = earnings.reduce((s, l) => s + n(l.amountPence), 0),
    expensesPence = statement.expenses
      .filter((e) => !e.voided)
      .reduce((s, e) => s + n(e.amount_pence), 0);
  const ledgerBookingIds = [
    ...new Set(earnings.map((e) => String(e.bookingId || "")).filter(Boolean)),
  ];
  const ledgerBookings = ledgerBookingIds.length
    ? (
        await db.query<{
          id: string;
          service_id: string;
          service_name: string;
        }>(
          "SELECT id,service_id,service_name FROM beauty.bookings WHERE professional_id=$1 AND id=ANY($2::uuid[])",
          [pro, ledgerBookingIds],
        )
      ).rows
    : [];
  const ledgerBookingMap = new Map(ledgerBookings.map((b) => [b.id, b]));
  const serviceEarnings = new Map<
    string,
    { serviceId: string; service: string; recordedProceedsPence: number }
  >();
  for (const entry of earnings) {
    const b = ledgerBookingMap.get(String(entry.bookingId));
    if (!b) continue;
    const row = serviceEarnings.get(b.service_id) || {
      serviceId: b.service_id,
      service: b.service_name,
      recordedProceedsPence: 0,
    };
    row.recordedProceedsPence += n(entry.amountPence);
    serviceEarnings.set(b.service_id, row);
  }
  const bookings = statement.bookings,
    completed = bookings.filter((b) => b.status === "completed");
  const waiting = new Set(
    activity.sources
      .filter((s) => s.channel === "waiting_list")
      .map((s) => s.booking_id),
  );
  const affected = new Set(
    bookings
      .filter((b) => ["cancelled", "no_show"].includes(String(b.status)))
      .map((b) => String(b.id)),
  );
  const months = new Map<
    string,
    {
      month: string;
      capturedPence: number;
      refundedPence: number;
      completedServiceValuePence: number;
    }
  >();
  for (
    let day = new Date(from.slice(0, 7) + "-01T00:00:00Z");
    day.toISOString().slice(0, 10) <= to;
    day.setUTCMonth(day.getUTCMonth() + 1)
  ) {
    const month = day.toISOString().slice(0, 7);
    months.set(month, {
      month,
      capturedPence: 0,
      refundedPence: 0,
      completedServiceValuePence: 0,
    });
  }
  for (const b of bookings) {
    const month = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
    }).format(new Date(String(b.startsAt)));
    const row = months.get(month) || {
      month,
      capturedPence: 0,
      refundedPence: 0,
      completedServiceValuePence: 0,
    };
    row.capturedPence += n(b.capturedPence);
    row.refundedPence += n(b.refundedPence);
    if (b.status === "completed")
      row.completedServiceValuePence += n(b.serviceValuePence);
    months.set(month, row);
  }
  const schedule = n(activity.summary.currentScheduleMinutes),
    booked = n(activity.summary.bookedMinutes);
  return {
    period: { from, to },
    summary: {
      ...activity.summary,
      grossBookedServiceValuePence: bookings
        .filter((b) =>
          ["confirmed", "completed", "no_show"].includes(String(b.status)),
        )
        .reduce((s, b) => s + n(b.serviceValuePence), 0),
      capturedPence: bookings.reduce((s, b) => s + n(b.capturedPence), 0),
      refundedPence: bookings.reduce((s, b) => s + n(b.refundedPence), 0),
      netCapturedPence: bookings.reduce(
        (s, b) => s + n(b.capturedPence) - n(b.refundedPence),
        0,
      ),
      recordedEarningsPence: earningsPence,
      expensesPence,
      earningsAfterRecordedExpensesPence: earningsPence - expensesPence,
      quotedCommissionPence: bookings.reduce(
        (s, b) => s + n(b.professionalFeePence),
        0,
      ),
      quotedProcessingPence: bookings.reduce(
        (s, b) => s + n(b.processingCostPence),
        0,
      ),
      requestedDepositsPence: bookings
        .filter(
          (b) =>
            ["confirmed", "completed", "no_show"].includes(String(b.status)) &&
            n(b.depositPence) < n(b.serviceValuePence),
        )
        .reduce((s, b) => s + n(b.depositPence), 0),
      scheduledRemainingPence: bookings
        .filter(
          (b) =>
            ["confirmed", "completed"].includes(String(b.status)) &&
            n(b.refundedPence) === 0 &&
            n(b.capturedPence) >= n(b.customerTotalPence) &&
            n(b.customerTotalPence) > 0,
        )
        .reduce(
          (s, b) =>
            s + Math.max(0, n(b.serviceValuePence) - n(b.payableNowPence)),
          0,
        ),
      averageCompletedAppointmentValuePence: completed.length
        ? Math.round(
            completed.reduce((s, b) => s + n(b.serviceValuePence), 0) /
              completed.length,
          )
        : null,
      scheduleOccupancyPercent: schedule
        ? Math.round((100 * booked) / schedule)
        : null,
      unusedScheduleMinutes: Math.max(0, schedule - booked),
      waitingListCompletedBookings: completed.filter((b) =>
        waiting.has(String(b.id)),
      ).length,
      waitingListNetCapturedPence: completed
        .filter((b) => waiting.has(String(b.id)))
        .reduce((s, b) => s + n(b.capturedPence) - n(b.refundedPence), 0),
      recordedRetainedProceedsPence: earnings
        .filter((l) => affected.has(String(l.bookingId)))
        .reduce((s, l) => s + n(l.amountPence), 0),
    },
    serviceEarnings: [...serviceEarnings.values()].sort(
      (a, b) => b.recordedProceedsPence - a.recordedProceedsPence,
    ),
    retention,
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    wallet,
    payouts,
    statement,
    methodology: [
      "Appointment figures use London start dates; payment amounts are current snapshots, not cash received within that date range. Journal entries use recording dates.",
      "Service earnings use booking-linked journal movements in the recording period, including linked refund/chargeback metadata. Unallocated or product entries are excluded from the service ranking; these are proceeds, not settled net profit.",
      "Recorded earnings sum payment/proceeds/refund/chargeback movements on professional pending, available, reserved and disputed accounts. Wallet snapshots and payout history are current/all-time, not period totals.",
      "Quoted commission and processing costs are original quotes, not final settled fees. Recorded earnings after recorded expenses excludes unrecorded costs and tax and is not taxable profit.",
      "Scheduled remaining service amounts use a fully captured, unrefunded original quote; off-platform settlements are unknown and refunded bookings are excluded. Requested deposits are not proof of collection.",
      "Schedule occupancy and unused minutes are estimates against the current weekly timetable, not a historical capacity audit or live bookable availability. They do not subtract breaks, leave, buffers or external calendars and occupancy can exceed 100% if hours changed.",
      "Summary counts use completed appointments. Qualified retention separately requires positive net captured payment and excludes recorded disputes; 30-day cohorts include only first visits at least 30 days old. These are historical observations, not forecasts.",
      "Waiting-list recovery requires an explicitly attributed offer and a completed booking. Net captured may include customer fees and is not profit or proof the offer caused revenue.",
      "Retained proceeds on cancellations/no-shows are actual included journal movements, not a claim of money that would otherwise have been lost. Policy reviews and disputes can change outcomes.",
      "Acquisition channels are optional customer-consented link attribution, not verified marketing origin. Unknown/unconsented traffic is not guessed.",
    ],
  };
}
export type BusinessReport = Awaited<ReturnType<typeof businessReport>>;
