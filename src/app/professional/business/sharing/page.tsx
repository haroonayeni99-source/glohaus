import {ContextHelp} from "@/components/professional-business/context-help";
import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { ShareBooking } from "@/components/professional-business/forms";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Shareable booking links · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  const data = await withIdentity(a.authId, async (db) => ({
    profile: (
      await db.query<{ slug: string }>(
        "SELECT slug FROM beauty.public_professionals WHERE id=$1",
        [a.professionalId],
      )
    ).rows[0],
    services: (
      await db.query<{ id: string; name: string }>(
        "SELECT id,name FROM beauty.public_services WHERE professional_id=$1 ORDER BY name,id LIMIT 101",
        [a.professionalId],
      )
    ).rows,
  }));
  return (
    <main
      id="main"
      className="pro-main pro-management-page professional-business-page"
    >
      <h1>Booking links</h1>
      <ContextHelp title="How this works"><p>
        Share your complete booking page or a specific service. Customers review
        current availability, prices and policies before checkout. Sharing never
        books or contacts clients automatically.
      </p></ContextHelp>
      {data.profile ? (
        <>
          <h2>Your personalised booking page</h2>
          <ShareBooking
            url={`https://www.glohaus.shop/p/${encodeURIComponent(data.profile.slug)}`}
          />
          <h2>Service-specific links</h2>
          {data.services.slice(0, 100).map((s) => (
            <details key={s.id} className="admin-detail-card">
              <summary>{s.name}</summary>
              <ShareBooking
                serviceId={s.id}
                url={`https://www.glohaus.shop/p/${encodeURIComponent(data.profile.slug)}?service=${s.id}#services`}
              />
            </details>
          ))}
          {data.services.length > 100 && <p>Showing the first 100 services.</p>}
          {!data.services.length && (
            <p>Publish a service to create a service-specific link.</p>
          )}
        </>
      ) : (
        <p>
          <Link href="/professional/profile">Publish your profile</Link> to get
          your booking link.
        </p>
      )}
      <ContextHelp title="How this works"><p>
        QR downloads and channel-labelled sharing use the existing booking
        links. Source attribution is optional and requires customer consent;
        untracked traffic stays unknown.
      </p></ContextHelp>
      <Link href="/professional/business/analytics">
        View booking-source reports →
      </Link>
    </main>
  );
}
