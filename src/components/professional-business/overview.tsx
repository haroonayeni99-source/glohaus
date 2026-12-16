import Link from "@/components/branded-link";
import type { WorkspaceOverview } from "@/modules/professional-business/workspace";
import { money } from "@/modules/professionals/domain";
import { reportingPresets } from "@/modules/professional-business/domain";
export const businessSections = [
  {
    href: "/professional/business/protection",
    title: "No-show protection",
    text: "Booking policies, trusted clients, attendance and evidence.",
  },
  {
    href: "/professional/business/sharing",
    title: "Booking links",
    text: "Your personalised page, service links, QR codes and sharing.",
  },
  {
    href: "/professional/clients",
    title: "Client management",
    text: "Client history, private records, contacts and imports.",
  },
  {
    href: "/professional/business/waiting",
    title: "Waiting lists",
    text: "Slot offers, notification settings and exclusive reservations.",
  },
  {
    href: "/professional/business/finance",
    title: "Financial management",
    text: "Receipts, outstanding balances, expenses and statements.",
  },
  {
    href: "/professional/business/analytics",
    title: "Business analytics",
    text: "Capacity, retention, services and booking sources.",
  },
];
export function BusinessSections() {
  return (
    <nav
      className="pro-business-sections"
      aria-label="Six business management sections"
    >
      {businessSections.map((x) => (
        <Link href={x.href} key={x.href}>
          <strong>{x.title}</strong>
          <span>{x.text}</span>
        </Link>
      ))}
    </nav>
  );
}
export function ReportingPeriod({ from, to }: { from: string; to: string }) {
  return (
    <>
      <nav
        className="workspace-section-links"
        aria-label="Quick reporting periods"
      >
        {reportingPresets()
          .slice(0, 4)
          .map((p) => (
            <Link key={p.label} href={`?from=${p.from}&to=${p.to}`}>
              {p.label}
            </Link>
          ))}
      </nav>
      <form className="pro-overview-period" method="get">
        <label>
          From
          <input name="from" type="date" defaultValue={from} required />
        </label>
        <label>
          To
          <input name="to" type="date" defaultValue={to} required />
        </label>
        <button className="pro-pink-button">Update overview</button>
      </form>
    </>
  );
}
export function BusinessOverview({
  data,
  from,
  to,
  compact = false,
}: {
  data: WorkspaceOverview;
  compact?: boolean;
  from: string;
  to: string;
}) {
  const r = data.report,
    rate = r.retention.clients
      ? Math.round((100 * r.retention.returning) / r.retention.clients)
      : null;
  const metrics = [
    ["Net captured payments", money(r.summary.netCapturedPence)],
    ["Recorded professional proceeds", money(r.summary.recordedEarningsPence)],
    [
      "Collected partial deposits / advances",
      money(data.collectedDepositsPence),
    ],
    [
      "Returning paid clients",
      rate === null
        ? "No qualifying clients"
        : `${rate}% (${r.retention.returning}/${r.retention.clients})`,
    ],
    [
      "Known outstanding service balances",
      money(r.directPayments.knownOutstandingPence),
    ],
    ["Pending wallet earnings · current", money(r.wallet.pendingPence)],
    ["Active waiting-list requests · current", String(data.waitingRequests)],
    [
      "Observed occupancy",
      r.capacity.occupancyPercent === null
        ? "No known capacity"
        : `${r.capacity.occupancyPercent}%`,
    ],
  ];
  if (compact)
    return (
      <section className="pro-home-figures" aria-label="Business figures">
        <div className="pro-section-header">
          <h2>Business figures</h2>
          <details>
            <summary>
              {from} – {to}
            </summary>
            <ReportingPeriod from={from} to={to} />
          </details>
        </div>
        <div className="pro-stat-grid">
          {[metrics[1], metrics[2], metrics[4], metrics[3]].map(
            ([label, value]) => (
              <article key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </article>
            ),
          )}
        </div>
        {r.directPayments.unreconciledBookings > 0 && (
          <p className="form-notice">
            {r.directPayments.unreconciledBookings} balances need
            reconciliation.
          </p>
        )}
        <details className="pro-context-help">
          <summary>About these figures</summary>
          <p>
            Journal-recorded proceeds are not settled bank receipts or profit.
            Collected partial deposits exclude refunded/full-prepayment
            bookings. Outstanding balances exclude unreconciled refunds and
            disputes.
          </p>
          <Link href={`/professional/business/finance?from=${from}&to=${to}`}>
            Open financial records
          </Link>
        </details>
      </section>
    );
  return (
    <section
      className="pro-panel pro-business-overview"
      aria-label="Business reporting overview"
    >
      <p className="pro-kicker">BUSINESS OVERVIEW</p>
      <h2>Your business, connected</h2>
      <ReportingPeriod from={from} to={to} />
      <p className="pro-overview-help">
        {from} to {to} · London dates. Appointment payment snapshots include
        customer fees; professional proceeds use journal dates. Current wallet
        and waiting-list figures are labelled separately.
      </p>
      <div className="pro-stat-grid">
        {metrics.map(([label, value]) => (
          <article key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </article>
        ))}
      </div>
      <p className="pro-overview-help">
        Collected partial deposits exclude full-prepayment bookings and refunded
        payments. {r.directPayments.unreconciledBookings} bookings require
        reconciliation and are excluded from known outstanding balances. Earlier
        or stale capacity remains unknown.
      </p>
      <BusinessSections />
      <Link href={`/professional/business/reports?from=${from}&to=${to}`}>
        Open the full report and download PDF or CSV →
      </Link>
    </section>
  );
}
