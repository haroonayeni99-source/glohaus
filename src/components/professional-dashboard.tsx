import Link from "@/components/branded-link";
import { CalendarDays, Clock3, UsersRound, MessageSquare } from "lucide-react";
import type { Account } from "@/modules/accounts/domain";
import type { ProfessionalDashboard as DashboardData } from "@/modules/dashboard/repository";
import type { SetupProgress } from "@/modules/professionals/setup";
import { setupSteps } from "@/modules/professionals/setup";
import type { MyActivity } from "@/modules/professional-activity/domain";
import { ProfessionalNavigation } from "./professional-navigation";
import { ProfessionalActivityStatus } from "./professional-activity-status";
import { LegacyHomeAnchor } from "./professional-business/legacy-home-anchor";
import { money } from "@/modules/professionals/domain";
export function ProfessionalDashboard({
  account,
  data,
  setup = null,
  activity = null,
  academyLabel = "Become a Trainer",
  academyStatus,
  businessOverview = null,
  businessSuiteEnabled = false,
}: {
  account: Account;
  data: DashboardData;
  setup?: SetupProgress | null;
  activity?: MyActivity | null;
  academyLabel?: string;
  academyStatus?: string;
  businessOverview?: React.ReactNode;
  businessSuiteEnabled?: boolean;
}) {
  const next = setup
    ? setupSteps.find(
        ([, , key]) => key !== "portfolio" && setup[key] === false,
      )
    : null;
  const access = data.access;
  const verificationRequired =
    access?.status === "restricted" ||
    (access?.status === "unverified" &&
      (access.starterBookingsRemaining ?? 5) <= 1);
  const today = data.today || [];
  const quick = [
    { href: "/professional/bookings", label: "Bookings", icon: CalendarDays },
    { href: "/professional/availability", label: "Availability", icon: Clock3 },
    { href: "/professional/clients", label: "Clients", icon: UsersRound },
    {
      href: "/messages?view=professional",
      label: "Messages",
      icon: MessageSquare,
    },
  ];
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        businessSuiteEnabled={businessSuiteEnabled}
        active="dashboard"
        displayName={account.displayName}
        professionalId={account.professionalId}
      />
      <LegacyHomeAnchor />
      <main id="main" className="pro-main pro-daily-home">
        <header className="pro-daily-heading">
          <h1>Hello, {account.displayName}.</h1>
          <Link className="pro-pink-button" href="/professional/bookings">
            View bookings
          </Link>
        </header>
        {next && (
          <section className="pro-action-notice" aria-label="Setup action">
            <span>Next step: {next[0]}</span>
            <Link href={next[1]}>Continue setup →</Link>
          </section>
        )}
        {verificationRequired && (
          <section
            className="pro-action-notice"
            aria-label="Verification required"
          >
            <strong>
              {access?.status === "restricted"
                ? "Account action required"
                : "Verification required for more bookings"}
            </strong>
            <Link href="/professional/profile#verification">
              Review verification →
            </Link>
          </section>
        )}
        {activity?.hidden && <ProfessionalActivityStatus initial={activity} />}
        <nav className="pro-daily-actions" aria-label="Quick actions">
          {quick.map((x) => {
            const Icon = x.icon;
            return (
              <Link href={x.href} key={x.href}>
                <Icon size={19} aria-hidden />
                {x.label}
              </Link>
            );
          })}
        </nav>
        <section className="pro-panel" aria-label="Academy training">
          <div className="pro-section-header">
            <h2>Teach with GLOHAUS Academy</h2>
            <Link className="pro-pink-button" href="/professional/academy">
              {academyLabel}
            </Link>
          </div>
          <p>
            {academyStatus ??
              "Share your skills independently or through a training organisation. Academy participation is optional."}
          </p>
        </section>
        {businessOverview || (
          <section
            className="pro-stat-grid"
            aria-label="Daily business figures"
          >
            {[
              [
                "Today's appointments",
                data.todayTotal === undefined
                  ? "Unavailable"
                  : String(data.todayTotal),
              ],
              ["New bookings today", String(data.stats.newBookings)],
              [
                "Available wallet balance",
                data.wallet ? money(data.wallet.availablePence) : "Unavailable",
              ],
              [
                "Pending wallet earnings",
                data.wallet ? money(data.wallet.pendingPence) : "Unavailable",
              ],
            ].map(([label, value]) => (
              <article key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </article>
            ))}
          </section>
        )}
        {(data.stats.unreadMessages > 0 ||
          data.stats.openOrders > 0 ||
          (data.wallet?.disputedPence || 0) > 0) && (
          <section className="pro-panel pro-attention">
            <h2>Needs attention</h2>
            {(data.wallet?.disputedPence || 0) > 0 && (
              <Link href="/professional/wallet">Review disputed funds →</Link>
            )}
            {data.stats.unreadMessages > 0 && (
              <Link href="/messages?view=professional">
                {data.stats.unreadMessages} unread messages →
              </Link>
            )}
            {data.stats.openOrders > 0 && (
              <Link href="/professional/orders">
                {data.stats.openOrders} orders to fulfil →
              </Link>
            )}
          </section>
        )}
        <section className="pro-panel pro-today">
          <div className="pro-section-header">
            <h2>Today’s appointments</h2>
            <Link href="/professional/bookings?view=all">View schedule →</Link>
          </div>
          {today.length ? (
            <div className="pro-appointment-list">
              {today.slice(0, 8).map((b) => (
                <Link href={`/account/bookings/${b.id}`} key={b.id}>
                  <time>
                    {new Intl.DateTimeFormat("en-GB", {
                      timeZone: "Europe/London",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(b.starts_at))}
                  </time>
                  <div>
                    <strong>{b.customer_name}</strong>
                    <span>{b.service_name}</span>
                  </div>
                  <span className={`pro-status pro-status-${b.status}`}>
                    {b.status.replaceAll("_", " ")}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p>
              {data.todayTotal === undefined
                ? "Today's schedule is unavailable."
                : "No appointments today."}
            </p>
          )}
          {(data.todayTotal || 0) > 8 && (
            <Link href="/professional/bookings">
              See all {data.todayTotal} appointments →
            </Link>
          )}
        </section>
      </main>
    </div>
  );
}
