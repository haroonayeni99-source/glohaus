import Link from "@/components/branded-link";
import type { ProfessionalDashboard } from "@/modules/dashboard/repository";
import { money } from "@/modules/professionals/domain";
export function PlanInsights({ data }: { data: ProfessionalDashboard }) {
  const d = data.insights;
  return (
    <section className="pro-panel">
      <h2>30-day insights</h2>
      {d ? (
        <>
          <div className="pro-stat-grid">
            {[
              ["Completed service value", money(d.completedServiceValuePence)],
              ["Completed appointments", String(d.completedBookings)],
              ["Repeat clients", String(d.repeatClients)],
              ["Average service value", money(d.averageServiceValuePence)],
              ["Cancellation rate", `${d.cancellationRate.toFixed(1)}%`],
              ["Busiest day", d.busiestWeekday || "Not enough data"],
            ].map(([label, value]) => (
              <article key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </article>
            ))}
          </div>
          {data.plan === "premium" && (
            <p>Quietest day: {d.quietestWeekday || "Not enough data"}.</p>
          )}
          <p>Completed service values are not captured cash or profit.</p>
        </>
      ) : (
        <p>
          <Link href="/professional/plans">
            View Pro and Premium insight features
          </Link>
        </p>
      )}
      <Link href="/professional/reviews">
        {data.stats.rating === null
          ? "No verified reviews yet"
          : `${data.stats.rating.toFixed(1)} / 5 · ${data.stats.reviewCount} verified reviews`}{" "}
        →
      </Link>
    </section>
  );
}
