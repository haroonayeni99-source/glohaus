import { LegacyBusinessAnchor } from "@/components/professional-business/legacy-home-anchor";
import "@/components/professional-business/business.css";
import Link from "@/components/branded-link";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withIdentity } from "@/lib/db";
import {
  businessSuiteReady,
  statementPeriod,
} from "@/modules/professional-business/domain";
import { businessStatement } from "@/modules/professional-business/repository";
import {
  BusinessSections,
  ReportingPeriod,
} from "@/components/professional-business/overview";
import { BusinessGettingStarted } from "@/components/professional-business/getting-started";
import {
  ExpenseForm,
  VoidExpense,
} from "@/components/professional-business/forms";
import { money } from "@/modules/professionals/domain";
export const dynamic = "force-dynamic";
export const metadata = { title: "Business records · GLOHAUS PRO" };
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
    return (
      <p role="alert">Choose a valid date range of no more than 366 days.</p>
    );
  const statement = await withIdentity(a.authId, (db) =>
    businessStatement(db, a.professionalId!, period.from, period.to),
  );
  return (
    <main
      id="main"
      className="pro-main pro-management-page professional-business-page"
    >
      <LegacyBusinessAnchor />
      <h1>Business records</h1>
      <BusinessSections />
      <BusinessGettingStarted />
      <nav
        aria-label="Previous business sections"
        className="workspace-section-links"
      >
        <Link id="share" href="/professional/business/sharing">
          Booking links
        </Link>
        <Link id="protection" href="/professional/business/protection">
          No-show protection
        </Link>
        <Link id="waiting" href="/professional/business/waiting">
          Waiting list
        </Link>
        <Link id="analytics" href="/professional/business/analytics">
          Analytics
        </Link>
      </nav>
      <section id="finance">
        <h2>Expenses</h2>
        <details className="pro-context-help">
          <summary>
            {period.from} – {period.to}
          </summary>
          <ReportingPeriod {...period} />
        </details>
        <details className="pro-context-help">
          <summary>Record an expense</summary>
          <ExpenseForm />
        </details>
        <a
          className="button"
          href={`/api/v1/professional/business/statement?from=${period.from}&to=${period.to}&format=csv`}
        >
          Download financial records CSV
        </a>
        <Link
          href={`/professional/business/finance?from=${period.from}&to=${period.to}`}
        >
          Open financial management →
        </Link>
        <ul>
          {statement.expenses.slice(0, 100).map((e) => (
            <li key={String(e.id)}>
              {String(e.incurred_on).slice(0, 10)} · {String(e.description)} ·{" "}
              {money(Number(e.amount_pence))} ·{" "}
              {e.voided ? "Voided" : <VoidExpense id={String(e.id)} />}
            </li>
          ))}
        </ul>
        {!statement.expenses.length && (
          <p>No expenses recorded for these dates.</p>
        )}
        <p>
          Private bookkeeping records. Expenses are not automatically tax
          deductible.
        </p>
      </section>
      <details className="pro-context-help">
        <summary>Appointment evidence downloads</summary>
        <p>
          Recorded policies, acknowledgements and events. Evidence does not
          guarantee a dispute outcome.
        </p>
        <ul>
          {statement.bookings
            .filter((b) => b.status !== "expired")
            .slice(0, 100)
            .map((b) => (
              <li key={String(b.id)}>
                {String(b.service)} · {String(b.status)} ·{" "}
                <a
                  href={`/api/v1/professional/business/booking-record/${b.id}`}
                >
                  JSON record
                </a>{" "}
                ·{" "}
                <a
                  href={`/api/v1/professional/business/booking-record/${b.id}?format=pdf`}
                >
                  PDF record
                </a>
              </li>
            ))}
        </ul>
      </details>
    </main>
  );
}
