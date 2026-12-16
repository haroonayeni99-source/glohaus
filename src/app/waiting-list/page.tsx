import {
  ReserveWaitingSlot,
  WaitingDeliveryPreferences,
  ReleaseWaitingSlot,
} from "@/components/professional-business/final-forms";
import "@/components/professional-business/business.css";
import Link from "@/components/branded-link";
import { z } from "zod";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import {
  WaitingListForm,
  WithdrawWaiting,
} from "@/components/professional-business/forms";
import {
  businessSuiteReady,
  londonTimeWindow,
} from "@/modules/professional-business/domain";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Your waiting list · GLOHAUS",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; date?: string }>;
}) {
  const access = await pageAccount("customer");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account,
    params = await searchParams;
  const data = await withIdentity(a.authId, async (db) => {
    const service = z.uuid().safeParse(params.service).success
      ? (
          await db.query<{ id: string; name: string; professional_id: string }>(
            "SELECT id,name,professional_id FROM beauty.public_services WHERE id=$1",
            [params.service],
          )
        ).rows[0]
      : null;
    const requests = (
      await db.query<{
        id: string;
        service_id: string;
        from_date: string;
        until_date: string;
        status: string;
        service_name: string | null;
        professional_name: string | null;
        start_minute: number;
        end_minute: number;
      }>(
        "SELECT w.id,w.service_id,w.from_date::text,w.until_date::text,w.start_minute,w.end_minute,w.status,s.name AS service_name,p.business_name AS professional_name FROM beauty.waitlist_requests w LEFT JOIN beauty.public_services s ON s.id=w.service_id LEFT JOIN beauty.public_professionals p ON p.id=w.professional_id WHERE w.customer_id=$1 ORDER BY w.created_at DESC LIMIT 100",
        [a.id],
      )
    ).rows;
    const offers = (
      await db.query<{
        id: string;
        starts_at: string;
        expires_at: string;
        service_id: string;
        slug: string;
      }>(
        "SELECT f.id,f.starts_at,f.expires_at,w.service_id,p.slug FROM beauty.waitlist_offers f JOIN beauty.waitlist_requests w ON w.id=f.request_id JOIN beauty.public_professionals p ON p.id=w.professional_id WHERE w.customer_id=$1 AND w.status='waiting' AND f.expires_at>now() ORDER BY f.created_at DESC LIMIT 100",
        [a.id],
      )
    ).rows;
    const delivery = (
      await db.query<{ email_enabled: boolean; push_enabled: boolean }>(
        "SELECT email_enabled,push_enabled FROM beauty.customer_waitlist_preferences WHERE customer_id=$1",
        [a.id],
      )
    ).rows[0];
    const holds = (
      await db.query<{ id: string; expires_at: string; starts_at: string }>(
        "SELECT id,expires_at,starts_at FROM beauty.waitlist_slot_holds WHERE customer_id=$1 AND status='held' AND expires_at>now() ORDER BY expires_at",
        [a.id],
      )
    ).rows;
    return {
      holds,
      delivery,
      service:
        service && businessSuiteReady(service.professional_id) ? service : null,
      requests,
      offers,
    };
  });
  return (
    <main
      id="main"
      className="pro-main pro-management-page professional-business-page"
    >
      <Link href="/account">← Your account</Link>
      <h1>Your waiting list</h1>
      <p>
        <Link href="/account/rebooking">
          Manage optional rebooking reminders
        </Link>
      </p>
      <p>
        Ask to hear when an appointment opens. This does not reserve a slot,
        create a booking or authorise a payment. Review the current service
        options, price and cancellation policy when you book. Times are shown in
        London time.
      </p>
      <p>
        <Link href="/account/notifications">Notification preferences</Link>
      </p>
      {data.service && (
        <section className="admin-detail-card" style={{ padding: 24 }}>
          <h2>{data.service.name}</h2>
          <WaitingListForm
            serviceId={data.service.id}
            initialDate={
              z.iso.date().safeParse(params.date).success
                ? params.date
                : undefined
            }
          />
        </section>
      )}
      <details className="admin-detail-card">
        <summary>Waiting-list offer alerts</summary>
        <WaitingDeliveryPreferences
          emailEnabled={data.delivery?.email_enabled ?? true}
          pushEnabled={data.delivery?.push_enabled ?? true}
        />
      </details>
      <section>
        <h2>Your temporary reservations</h2>
        {data.holds.map((h) => (
          <p key={h.id}>
            Held until{" "}
            {new Date(h.expires_at).toLocaleTimeString("en-GB", {
              timeZone: "Europe/London",
            })}{" "}
            London. <ReleaseWaitingSlot id={h.id} />
          </p>
        ))}
        {!data.holds.length && (
          <p>
            No active temporary reservation. An invitation alone does not
            reserve a slot.
          </p>
        )}
      </section>
      <section>
        <h2>Recent availability alerts</h2>
        {data.offers.length ? (
          <ul>
            {data.offers.map((o) => (
              <li key={o.id}>
                {new Intl.DateTimeFormat("en-GB", {
                  timeZone: "Europe/London",
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(o.starts_at))}{" "}
                ·{" "}
                <ReserveWaitingSlot
                  offerId={o.id}
                  href={`/p/${o.slug}?via=waiting_list&offer=${o.id}&bookService=${o.service_id}&bookDate=${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(o.starts_at))}&bookTime=${encodeURIComponent(new Date(o.starts_at).toISOString())}`}
                />{" "}
                <Link
                  href={`/p/${o.slug}?via=waiting_list&offer=${o.id}&bookService=${o.service_id}&bookDate=${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(o.starts_at))}&bookTime=${encodeURIComponent(new Date(o.starts_at).toISOString())}`}
                >
                  Check and book this appointment
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            No current availability alerts. You can still check the
            professional’s live booking page.
          </p>
        )}
      </section>
      <section>
        <h2>Your requests</h2>
        {data.requests.length ? (
          <ul>
            {data.requests.map((r) => (
              <li key={r.id}>
                {r.professional_name || "Professional"} ·{" "}
                {r.service_name || "Service not currently available"} ·{" "}
                {r.from_date} to {r.until_date} ·{" "}
                {londonTimeWindow(r.start_minute, r.end_minute)} · {r.status}
                {r.status === "waiting" && <WithdrawWaiting id={r.id} />}
              </li>
            ))}
          </ul>
        ) : (
          <p>
            You have not joined a waiting list yet. Choose a service and date on
            a professional’s booking page.
          </p>
        )}
      </section>
    </main>
  );
}
