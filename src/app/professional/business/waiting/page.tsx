import "@/components/professional-business/business.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import {
  businessSuiteReady,
  londonTimeWindow,
} from "@/modules/professional-business/domain";
import {
  WaitingSettings,
  CloseWaitingRequest,
  ManualWaitingOffer,
} from "@/components/professional-business/operations-forms";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Waiting-list management · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  if (!businessSuiteReady(a.professionalId!)) notFound();
  const data = await withIdentity(a.authId, async (db) => ({
    holds: (
      await db.query<{
        data: {
          id: string;
          startsAt: string;
          expiresAt: string;
          customerName: string;
        }[];
      }>("SELECT beauty.my_waitlist_reservations() AS data")
    ).rows[0].data,
    settings: (
      await db.query<{
        mode: string;
        offer_minutes: number;
        reservation_minutes: number;
      }>(
        "SELECT mode,offer_minutes,reservation_minutes FROM beauty.professional_waitlist_settings WHERE professional_id=$1",
        [a.professionalId],
      )
    ).rows[0],
    requests: (
      await db.query<{
        id: string;
        customer_name: string;
        name: string;
        from_date: string;
        until_date: string;
        start_minute: number;
        end_minute: number;
      }>(
        "SELECT w.id,w.customer_name,s.name,w.from_date::text,w.until_date::text,w.start_minute,w.end_minute FROM beauty.waitlist_requests w JOIN beauty.services s ON s.id=w.service_id WHERE w.professional_id=$1 AND w.status='waiting' AND w.until_date>=(now() AT TIME ZONE 'Europe/London')::date ORDER BY w.created_at LIMIT 100",
        [a.professionalId],
      )
    ).rows,
  }));
  return (
    <main id="main" className="pro-main pro-management-page professional-business-page">
      <Link href="/professional/business">← Business workspace</Link>
      <h1>Waiting-list management</h1>
      <WaitingSettings
        mode={data.settings?.mode || "both"}
        minutes={data.settings?.offer_minutes || 30}
        reservationMinutes={data.settings?.reservation_minutes || 5}
      />
      <p>
        Manual offers use the same matching and notification safeguards as
        automatic offers. Offers are invitations; normal first-come booking and
        payment checks still apply. Clients can explicitly claim an offer to
        start a short exclusive reservation; merely viewing an invitation
        creates no hold.
      </p>
      <section>
        <h2>Active exclusive reservations</h2>
        {data.holds.map((h) => (
          <p key={h.id}>
            {h.customerName} ·{" "}
            {new Date(h.startsAt).toLocaleString("en-GB", {
              timeZone: "Europe/London",
            })}{" "}
            · Held until{" "}
            {new Date(h.expiresAt).toLocaleTimeString("en-GB", {
              timeZone: "Europe/London",
            })}
            . Payment is not confirmed by a reservation.
          </p>
        ))}
        {!data.holds.length && <p>No active exclusive reservation.</p>}
      </section>
      {data.requests.map((r) => (
        <details
          key={r.id}
          className="admin-detail-card"
          style={{ padding: 20, marginTop: 16 }}
        >
          <summary>
            {r.name} · {r.customer_name}
          </summary>
          <p>
            {r.from_date} to {r.until_date} ·{" "}
            {londonTimeWindow(r.start_minute, r.end_minute)}
          </p>
          <CloseWaitingRequest id={r.id} />
          <ManualWaitingOffer
            id={r.id}
            from={r.from_date}
            until={r.until_date}
          />
        </details>
      ))}
      {!data.requests.length && <p>No active waiting-list requests.</p>}
    </main>
  );
}
