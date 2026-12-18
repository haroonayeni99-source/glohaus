import { ownerAnalyticsPreview } from "@/modules/professional-business/owner-preview";
import { notFound } from "next/navigation";
import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { AnalyticsView } from "@/components/professional-analytics/analytics-view";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { analyticsPeriod } from "@/modules/professional-business/analytics-request";
import { professionalAnalytics } from "@/modules/professional-business/analytics-repository";
export async function AnalyticsPage({
  searchParams,
  ownerPreview = false,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
  ownerPreview?: boolean;
}) {
  const access = await pageAccount(
    "professional",
    ownerPreview
      ? "/professional/analytics-preview"
      : "/professional/business/analytics",
  );
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  if (ownerPreview && !ownerAnalyticsPreview(a)) notFound();
  else if (!ownerPreview && !businessSuiteReady(a.professionalId!)) notFound();
  const basePath = ownerPreview
    ? "/professional/analytics-preview"
    : "/professional/business/analytics";
  const params = await searchParams,
    query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  const period = analyticsPeriod(query);
  if (!period)
    return (
      <main id="main" className="pro-main pro-management-page">
        <h1>Analytics</h1>
        <p role="alert">
          Choose a valid reporting period of no more than 366 days.
        </p>
        <Link href={basePath}>Reset reporting period</Link>
      </main>
    );
  let data;
  try {
    data = await withIdentity(a.authId, (db) =>
      professionalAnalytics(db, a.professionalId!, period),
    );
  } catch {
    return (
      <main id="main" className="pro-main pro-management-page">
        <h1>Analytics</h1>
        <p role="alert">
          Your analytics could not be loaded. Your records are unchanged.
        </p>
        <Link href={`${basePath}?from=${period.from}&to=${period.to}`}>
          Try again
        </Link>
        {!ownerPreview && (
          <p>
            <Link href="/professional/business/reports">
              Open detailed reports
            </Link>
          </p>
        )}
      </main>
    );
  }
  return <AnalyticsView data={data} ownerPreview={ownerPreview} />;
}
