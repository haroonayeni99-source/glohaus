import "@/components/professional-business/business.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import {
  businessSuiteReady,
  statementPeriod,
  reportingPresets,
  londonDay,
} from "@/modules/professional-business/domain";
import { ukTaxYearPresets } from "@/modules/professional-business/operations-domain";
import { businessReport } from "@/modules/professional-business/reports";
import { money } from "@/modules/professionals/domain";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Financial and business reports · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  if (!businessSuiteReady(a.professionalId!)) notFound();
  const p = await searchParams,
    q = new URLSearchParams();
  if (p.from) q.set("from", p.from);
  if (p.to) q.set("to", p.to);
  const period = statementPeriod(q);
  if (!period)
    return <p role="alert">Choose a valid period of no more than 366 days.</p>;
  const report = await withIdentity(a.authId, (db) =>
    businessReport(db, a.professionalId!, period.from, period.to),
  );
  const s = report.summary,
    download = `/api/v1/professional/business/reports?from=${period.from}&to=${period.to}`;
  const cash: [string, number][] = [
    ["Gross booked service value", s.grossBookedServiceValuePence],
    ["Captured payments (including customer fees)", s.capturedPence],
    ["Refunded payments", s.refundedPence],
    ["Net captured payments", s.netCapturedPence],
    ["Journal-recorded professional proceeds", s.recordedEarningsPence],
    ["Recorded expenses", s.expensesPence],
    [
      "Proceeds less recorded expenses (estimate)",
      s.earningsAfterRecordedExpensesPence,
    ],
    ["Original quoted commission", s.quotedCommissionPence],
    ["Original quoted processing costs", s.quotedProcessingPence],
    [
      "Requested deposit amounts (not proof of collection)",
      s.requestedDepositsPence,
    ],
    [
      "Scheduled remaining service amounts (estimate)",
      s.scheduledRemainingPence,
    ],
    [
      "Completed waiting-list bookings: net captured",
      s.waitingListNetCapturedPence,
    ],
    [
      "Recorded proceeds retained on cancelled/no-show bookings",
      s.recordedRetainedProceedsPence,
    ],
  ];
  const rows = (key: string) =>
    Array.isArray((s as unknown as Record<string, unknown>)[key])
      ? ((s as unknown as Record<string, unknown[]>)[key] as Record<
          string,
          unknown
        >[])
      : [];
  return (
    <main className="pro-main pro-management-page professional-business-page">
      <Link href="/professional/business">← Business workspace</Link>
      <h1>Financial and business reports</h1>
      <p>
        Custom reporting period: {period.from} to {period.to}. London dates.
        Records only; no tax liability or guaranteed profit is calculated.
      </p>
      <nav className="workspace-section-links" aria-label="Reporting periods">
        {[...reportingPresets(), ...ukTaxYearPresets(londonDay())].map((x) => (
          <Link
            className="button small"
            key={x.label}
            href={`?from=${x.from}&to=${x.to}`}
          >
            {x.label}
          </Link>
        ))}
      </nav>
      <form className="editor-form" method="get">
        <label>
          From
          <input type="date" name="from" defaultValue={period.from} required />
        </label>
        <label>
          To
          <input type="date" name="to" defaultValue={period.to} required />
        </label>
        <button className="button">Update report</button>
      </form>
      <p>
        <a className="button" href={`${download}&format=pdf`}>
          Download PDF statement
        </a>{" "}
        <a className="button" href={`${download}&format=csv`}>
          Download analytics CSV
        </a>{" "}
        <Link
          href={`/api/v1/professional/business/statement?from=${period.from}&to=${period.to}&format=csv`}
        >
          Download detailed financial CSV
        </Link>
      </p>
      <section>
        <h2>Recorded financial activity</h2>
        <dl>
          {cash.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{money(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2>Current wallet — separate from selected-period activity</h2>
        <p>
          Pending {money(report.wallet.pendingPence)} · Available{" "}
          {money(report.wallet.availablePence)} · Reserved{" "}
          {money(report.wallet.reservedPence)} · Processing{" "}
          {money(report.wallet.processingPence)} · Disputed{" "}
          {money(report.wallet.disputedPence)}
        </p>
        <p>
          All-time recorded bank payouts: {money(report.payouts.totalPaidPence)}
          .{" "}
          <Link href="/professional/wallet">
            View payout statuses and disputes
          </Link>
          .
        </p>
      </section>
      <section>
        <h2>Appointments and capacity model</h2>
        <p>
          {Number(s.completed)} completed · {Number(s.cancelled)} cancelled ·{" "}
          {Number(s.noShows)} recorded no-shows.
        </p>
        <p>
          Average completed appointment service value:{" "}
          {s.averageCompletedAppointmentValuePence === null
            ? "Not enough completed appointments"
            : money(s.averageCompletedAppointmentValuePence)}
          .
        </p>
        <p>
          Current-timetable occupancy estimate:{" "}
          {s.scheduleOccupancyPercent === null
            ? "No scheduled hours"
            : `${s.scheduleOccupancyPercent}%`}
          . Unused timetable estimate: {s.unusedScheduleMinutes} minutes. This
          is not live bookable availability; leave, buffers, external
          commitments and historical schedule changes are excluded.
        </p>
        <p>
          {Number(s.returningClients)} returning clients from{" "}
          {Number(s.clients)} clients with completed appointments;{" "}
          {Number(s.futureRebookedClients)} have a confirmed future booking.{" "}
          <Link href="/professional/performance">
            View qualified cohort retention
          </Link>
          .
        </p>
      </section>
      <section>
        <h2>Qualified retention and rebooking</h2>
        <p>
          {report.retention.returning} returning clients from{" "}
          {report.retention.clients} paid, undisputed clients in the selected
          completion dates; {report.retention.rebooked} currently have a future
          confirmed booking.
        </p>
        <p>
          30-day return cohort: {report.retention.cohortReturned} of{" "}
          {report.retention.cohortClients} mature first-time clients returned
          within 30 days.{" "}
          {report.retention.cohortClients
            ? `${Math.round((100 * report.retention.cohortReturned) / report.retention.cohortClients)}%`
            : "No mature cohort yet"}
          .
        </p>
      </section>
      <section>
        <h2>Services by recorded professional proceeds</h2>
        <p>
          Booking-linked journal movements recorded in this period, including
          linked refunds and chargebacks. Excludes unallocated/product entries
          and tax; not a bank settlement report.
        </p>
        <ul>
          {report.serviceEarnings.map((s) => (
            <li key={s.serviceId}>
              {s.service} · {money(s.recordedProceedsPence)}
            </li>
          ))}
        </ul>
        {!report.serviceEarnings.length && (
          <p>
            No booking-linked professional proceeds recorded in this period.
          </p>
        )}
      </section>
      <section>
        <h2>Services by completed booked value</h2>
        <ul>
          {rows("services").map((x, i) => (
            <li key={i}>
              {String(x.service_name)} · {String(x.appointments)} completed ·{" "}
              {money(Number(x.completed_service_value_pence))}
            </li>
          ))}
        </ul>
        {!rows("services").length && (
          <p>No completed services in this period.</p>
        )}
      </section>
      <section>
        <h2>Busiest days and times</h2>
        <ul>
          {rows("times").map((x, i) => (
            <li key={i}>
              {
                [
                  "",
                  "Monday",
                  "Tuesday",
                  "Wednesday",
                  "Thursday",
                  "Friday",
                  "Saturday",
                  "Sunday",
                ][Number(x.weekday)]
              }{" "}
              {String(x.hour).padStart(2, "0")}:00 London ·{" "}
              {String(x.appointments)} appointments
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Consented booking-link sources</h2>
        <ul>
          {rows("sources").map((x, i) => (
            <li key={i}>
              {String(x.channel)} · {String(x.appointments)} appointments
            </li>
          ))}
        </ul>
        {!rows("sources").length && (
          <p>
            No consented link attribution in this period. Unrecorded sources are
            unknown.
          </p>
        )}
        <p>
          {s.waitingListCompletedBookings} completed bookings explicitly
          attributed to a waiting-list offer. These figures do not prove
          additional profit.
        </p>
      </section>
      <section>
        <h2>Monthly payment snapshots</h2>
        <p>
          Snapshots for appointments in the selected dates; first and last
          months may be partial.
        </p>
        <ul>
          {report.months.map((m) => (
            <li key={m.month}>
              {m.month} · Captured {money(m.capturedPence)} · Refunded{" "}
              {money(m.refundedPence)} · Net captured{" "}
              {money(m.capturedPence - m.refundedPence)}
            </li>
          ))}
        </ul>
      </section>
      <details>
        <summary>How every figure is calculated</summary>
        <ul>
          {report.methodology.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
    </main>
  );
}
