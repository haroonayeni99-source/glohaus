import "@/components/professional-business/business.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import {
  ExpenseForm,
  ShareBooking,
  VoidExpense,
} from "@/components/professional-business/forms";
import {
  businessSuiteReady,
  statementPeriod,
} from "@/modules/professional-business/domain";
import { businessStatement } from "@/modules/professional-business/repository";
import { money } from "@/modules/professionals/domain";
import { BusinessGettingStarted } from "@/components/professional-business/getting-started";
import {
  reportingPresets,
  londonTimeWindow,
} from "@/modules/professional-business/domain";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Client tools and financial records · GLOHAUS PRO",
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
  const params = await searchParams,
    query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  const period = statementPeriod(query);
  if (!period)
    return (
      <p role="alert">Choose a valid date range of no more than 366 days.</p>
    );
  const data = await withIdentity(a.authId, async (db) => {
    const statement = await businessStatement(
      db,
      a.professionalId!,
      period.from,
      period.to,
    );
    const profile = (
      await db.query<{ slug: string | null; publication_status: string }>(
        "SELECT slug,'published'::text AS publication_status FROM beauty.public_professionals WHERE id=$1",
        [a.professionalId],
      )
    ).rows[0] || { slug: null, publication_status: "draft" };
    const attendance = (
      await db.query<{ status: string; appointments: number }>(
        "SELECT status,count(*)::integer AS appointments FROM beauty.bookings WHERE professional_id=$1 AND (starts_at AT TIME ZONE 'Europe/London')::date BETWEEN $2 AND $3 AND status IN('confirmed','completed','cancelled','no_show') GROUP BY status ORDER BY status",
        [a.professionalId, period.from, period.to],
      )
    ).rows;
    const services = (
      await db.query<{ id: string; name: string }>(
        "SELECT id,name FROM beauty.public_services WHERE professional_id=$1 ORDER BY name,id LIMIT 101",
        [a.professionalId],
      )
    ).rows;
    const weekdays = (
      await db.query<{ day: number; appointments: number }>(
        "SELECT extract(isodow FROM starts_at AT TIME ZONE 'Europe/London')::integer AS day,count(*)::integer AS appointments FROM beauty.bookings WHERE professional_id=$1 AND (starts_at AT TIME ZONE 'Europe/London')::date BETWEEN $2 AND $3 AND status IN('confirmed','completed','no_show') GROUP BY day ORDER BY appointments DESC,day",
        [a.professionalId, period.from, period.to],
      )
    ).rows;
    const waiting = (
      await db.query<{
        id: string;
        customer_name: string;
        from_date: string;
        until_date: string;
        service_id: string;
        service_name: string;
        start_minute: number;
        end_minute: number;
      }>(
        "SELECT w.id,w.customer_name,w.from_date::text,w.until_date::text,w.service_id,s.name AS service_name,w.start_minute,w.end_minute FROM beauty.waitlist_requests w JOIN beauty.services s ON s.id=w.service_id AND s.professional_id=w.professional_id WHERE w.professional_id=$1 AND w.status='waiting' AND w.until_date>=(now() AT TIME ZONE 'Europe/London')::date ORDER BY w.created_at LIMIT 100",
        [a.professionalId],
      )
    ).rows;
    return { statement, profile, services, attendance, weekdays, waiting };
  });
  const captured = data.statement.bookings.reduce(
      (t, b) => t + Number(b.capturedPence),
      0,
    ),
    refunded = data.statement.bookings.reduce(
      (t, b) => t + Number(b.refundedPence),
      0,
    ),
    expenses = data.statement.expenses
      .filter((e) => !e.voided)
      .reduce((t, e) => t + Number(e.amount_pence), 0);
  return (
    <div className="pro-app">
      <ProfessionalNavigation active="more" displayName={a.displayName} />
      <main
        id="main"
        className="pro-main pro-management-page professional-business-page"
      >
        <Link href="/professional/tools">← Business tools</Link>
        <h1>Clients, bookings and business records</h1>
        <p><Link href="/professional/business/controls">Trusted-client controls</Link> · <Link href="/professional/business/settlements">Off-platform payment records</Link></p>
      <BusinessGettingStarted />
        <nav className="workspace-section-links" aria-label="Business operations"><Link href="/professional/business/contacts">Manual contacts and CSV import/export</Link><Link href="/professional/business/waiting">Manage waiting-list offers</Link><Link href="/professional/business/reports">Custom financial and analytics reports</Link></nav>
        <nav
          className="workspace-section-links"
          aria-label="Business records sections"
        >
          {[
            ["Share booking page", "share"],
            ["No-show protection", "protection"],
            ["Waiting list", "waiting"],
            ["Financial records", "finance"],
            ["Booking analytics", "analytics"],
          ].map(([name, id]) => (
            <a key={id} href={`#${id}`}>
              {name}
            </a>
          ))}
          <Link href="/professional/clients">Client records</Link>
        </nav>
        <section
          id="share"
          className="admin-detail-card"
          style={{ padding: 24, marginTop: 20 }}
        >
          <h2>Your shareable booking page</h2>
          {data.profile.publication_status === "published" &&
          data.profile.slug ? (
            <ShareBooking
              url={`https://www.glohaus.shop/p/${data.profile.slug}`}
            />
          ) : (
            <p>
              <Link href="/professional/profile">
                Publish your professional profile
              </Link>{" "}
              to share a booking page.
            </p>
          )}
          <p>
            Your page shows current services, prices, portfolio, reviews and
            availability. Sharing a link never books on a client’s behalf or
            changes your fees.
          </p>
          {data.profile.slug && data.services.length > 0 && (
            <details>
              <summary>Share a specific service</summary>
              <p>
                Clients arrive with that service selected and can review its
                current options, price and availability before booking.
              </p>
              {data.services.slice(0, 100).map((service) => (
                <article key={service.id} className="business-service-share">
                  <h3>{service.name}</h3>
                  <ShareBooking
                    url={`https://www.glohaus.shop/p/${encodeURIComponent(data.profile.slug!)}?service=${encodeURIComponent(service.id)}#services`}
                    serviceId={service.id}
                  />
                </article>
              ))}
              {data.services.length > 100 && (
                <p>
                  Showing the first 100 published services. Manage your service
                  menu to keep your shareable choices current.
                </p>
              )}
            </details>
          )}
        </section>
        <section
          id="protection"
          className="admin-detail-card"
          style={{ padding: 24, marginTop: 20 }}
        >
          <h2>No-show protection</h2>
          <p>
            Your existing deposits, payment choices and accepted cancellation
            rules apply. No new fees or automatic financial penalties have been
            introduced. Medical or exceptional circumstances and disputes still
            follow the existing review process.
          </p>
          <p>
            <Link href="/professional/policies">
              Manage current booking policies
            </Link>{" "}
            ·{" "}
            <Link href="/professional/settings/notifications">
              Check reminder preferences
            </Link>{" "}
            ·{" "}
            <Link href="/professional/bookings">
              Manage attendance and appointments
            </Link>
          </p>
          <p>
            Open a client record for attendance history. Download the recorded
            policy, acknowledgement and event timeline for an appointment below;
            this evidence does not guarantee a dispute outcome.
          </p>
        </section>
        <section
          id="waiting"
          className="admin-detail-card"
          style={{ padding: 24, marginTop: 20 }}
        >
          <h2>Your waiting list</h2>
          <p>
            Cancelled or rescheduled slots are matched to opted-in clients’
            requested service, dates and London-time window. Notifications do
            not hold a slot; normal availability, deposits and payment checks
            still apply. Only the professional and the requesting client can see
            their request.
          </p>
          {data.waiting.length ? (
            <ul>
              {data.waiting.map((w) => (
                <li key={w.id}>
                  <strong>{w.service_name}</strong> · {w.customer_name} ·{" "}
                  {w.from_date} to {w.until_date} ·{" "}
                  {londonTimeWindow(w.start_minute, w.end_minute)}
                </li>
              ))}
            </ul>
          ) : (
            <p>No active waiting-list requests.</p>
          )}
          {data.waiting.length === 100 && (
            <p>Showing the first 100 active requests.</p>
          )}
        </section>
        <section
          id="finance"
          className="admin-detail-card"
          style={{ padding: 24, marginTop: 20 }}
        >
          <h2>Financial records and expenses</h2>
          <nav
            className="workspace-section-links"
            aria-label="Quick reporting periods"
          >
            {reportingPresets().map((preset) => (
              <Link
                key={preset.label}
                className="button small"
                aria-current={
                  period.from === preset.from && period.to === preset.to
                    ? "page"
                    : undefined
                }
                href={`/professional/business?from=${preset.from}&to=${preset.to}#finance`}
              >
                {preset.label}
              </Link>
            ))}
          </nav>
          <form method="get" className="editor-form">
            <label>
              From
              <input
                name="from"
                type="date"
                defaultValue={period.from}
                required
              />
            </label>
            <label>
              To
              <input name="to" type="date" defaultValue={period.to} required />
            </label>
            <button className="button">Update reporting dates</button>
          </form>
          <p>
            Appointments from {period.from} to {period.to}, using London dates.
          </p>
          <p>
            {money(captured)} captured · {money(refunded)} refunded ·{" "}
            {money(captured - refunded)} net captured · {money(expenses)}{" "}
            recorded expenses
          </p>
          <p>
            Captured payments may include deposits and customer fees; these
            figures are not profit or taxable earnings. Payment figures are
            current snapshots for appointments in the selected period; journal
            entries use their actual recording dates. Quoted fees and proceeds
            are the original quote, not a final settlement calculation. Expenses
            are your entries and are not automatically tax deductible.
          </p>
          <p>
            <Link href="/professional/wallet">
              View actual wallet balances, payout history and disputes
            </Link>
          </p>
          <a
            className="button"
            href={`/api/v1/professional/business/statement?from=${period.from}&to=${period.to}&format=csv`}
          >
            Download financial records CSV
          </a>
          <h3>Record an expense</h3>
          <ExpenseForm />
          <h3>Expense records</h3>
          {data.statement.expenses.length ? (
            <ul>
              {data.statement.expenses.slice(0, 100).map((e) => (
                <li key={String(e.id)}>
                  {String(e.incurred_on).slice(0, 10)} · {String(e.description)}{" "}
                  · {money(Number(e.amount_pence))} ·{" "}
                  {e.voided ? "Voided" : <VoidExpense id={String(e.id)} />}
                </li>
              ))}
            </ul>
          ) : (
            <p>No expenses recorded for these dates.</p>
          )}
        </section>
        <section
          id="analytics"
          className="admin-detail-card"
          style={{ padding: 24, marginTop: 20 }}
        >
          <h2>Attendance and busiest days</h2>
          <p>
            Counts use appointment start dates in the selected reporting period.
            Cancelled appointments are excluded from busiest-day counts;
            confirmed appointments may be in the future.
          </p>
          {data.attendance.length ? (
            <ul>
              {data.attendance.map((r) => (
                <li key={r.status}>
                  {r.status.replaceAll("_", " ")}: {r.appointments}
                </li>
              ))}
            </ul>
          ) : (
            <p>No recorded appointments in this period.</p>
          )}
          {data.weekdays.length ? (
            <ol>
              {data.weekdays.map((d) => (
                <li key={d.day}>
                  {
                    [
                      "Monday",
                      "Tuesday",
                      "Wednesday",
                      "Thursday",
                      "Friday",
                      "Saturday",
                      "Sunday",
                    ][d.day - 1]
                  }
                  : {d.appointments}
                </li>
              ))}
            </ol>
          ) : (
            <p>No busiest-day ranking is available yet.</p>
          )}
          <p>
            <Link href="/professional/performance">
              See repeat clients, acquisition sources and popular services in
              your Business Hub
            </Link>
          </p>
          <h3>Appointment evidence downloads</h3>
          <ul>
            {data.statement.bookings
              .filter((b) => b.status !== "expired")
              .slice(0, 100)
              .map((b) => (
                <li key={String(b.id)}>
                  {String(b.service)} · {String(b.status)} ·{" "}
                  <a
                    href={`/api/v1/professional/business/booking-record/${b.id}`}
                  >
                    Download private appointment record
                  </a>
                </li>
              ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
