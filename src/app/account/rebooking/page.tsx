import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { RebookingPreference } from "@/components/professional-business/rebooking-preference";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Your rebooking reminders · GLOHAUS",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("customer");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  const rows = await withIdentity(
    a.authId,
    async (db) =>
      (
        await db.query<{
          professional_id: string;
          business_name: string;
          enabled: boolean | null;
          interval_days: number | null;
        }>(
          "SELECT DISTINCT b.professional_id,coalesce(p.business_name,'A previous professional') AS business_name,r.enabled,r.interval_days FROM beauty.bookings b LEFT JOIN beauty.public_professionals p ON p.id=b.professional_id LEFT JOIN beauty.customer_rebooking_preferences r ON r.customer_id=b.customer_id AND r.professional_id=b.professional_id WHERE b.customer_id=$1 AND b.status='completed' ORDER BY business_name LIMIT 100",
          [a.id],
        )
      ).rows,
  );
  const available = rows.filter(
    (r) => r.enabled || businessSuiteReady(r.professional_id),
  );
  return (
    <main id="main" className="page-shell">
      <Link href="/account">← Your account</Link>
      <h1>Your optional rebooking reminders</h1>
      <p>
        Choose reminders only for professionals you have visited. Professionals
        cannot opt you in. Reminders stop while you have a future appointment.
        They do not book or charge you.
      </p>
      <p>
        Email and push also follow your{" "}
        <Link href="/account/notifications">
          rebooking email and reminder push preferences
        </Link>
        . You can turn off a professional below without changing other
        preferences. An email already being sent cannot be recalled.
      </p>
      {available.map((r) => (
        <section
          className="admin-detail-card"
          style={{ padding: 24, marginTop: 20 }}
          key={r.professional_id}
        >
          <h2>{r.business_name}</h2>
          <RebookingPreference
            professionalId={r.professional_id}
            enabled={!!r.enabled}
            days={r.interval_days || 28}
          />
        </section>
      ))}
      {!available.length && (
        <p>No completed visits with an available reminder option yet.</p>
      )}
    </main>
  );
}
