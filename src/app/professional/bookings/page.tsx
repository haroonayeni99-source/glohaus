export const dynamic = "force-dynamic";

import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { BookingList, type ArrivalSummary } from "@/components/booking-list";
import { BookingNavigation } from "@/components/booking-navigation";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { bookingListOptions } from "@/modules/bookings/listing";
import { bookingPage } from "@/modules/bookings/repository";
import { money } from "@/modules/professionals/domain";
export default async function Bookings({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; after?: string }>;
}) {
  const options = bookingListOptions(await searchParams);
  const result = await pageAccount("professional");
  if (!result.account)
    return (
      <div className="standalone-message">
        <AccessMessage code={result.error} />
      </div>
    );
  const account = result.account;
  const data = await withIdentity(account.authId, async (db) => ({
    page: await bookingPage(
      db,
      { role: "professional", id: account.professionalId! },
      options,
    ),
    arrivals: (
      await db.query<{ data: Record<string, ArrivalSummary> }>(
        "SELECT beauty.my_arrival_summaries() AS data",
      )
    ).rows[0].data,
    totals: (
      await db.query<{ captured: number; refunded: number }>(
        "SELECT coalesce(sum(p.captured_pence),0)::integer AS captured,coalesce(sum(p.refunded_pence),0)::integer AS refunded FROM beauty.payments p JOIN beauty.bookings b ON b.id=p.booking_id WHERE b.professional_id=$1",
        [account.professionalId],
      )
    ).rows[0],
  }));
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="bookings"
        displayName={account.displayName}
        professionalId={account.professionalId}
      />
      <main id="main" className="pro-main pro-list-page">

        <h1>Bookings</h1>
        <p className="pro-page-lead">Manage appointments and history. Payment amounts are verified captures.</p>
        <details className="pro-context-help">
          <summary>Payment summary</summary>{" "}
          <div className="pro-stat-grid pro-booking-summary">
            <article>
              <strong>{money(data.totals.captured)}</strong>
              <span>Captured payments (including fees)</span>
            </article>
            <article>
              <strong>{money(data.totals.refunded)}</strong>
              <span>Refunded</span>
            </article>
            <article>
              <strong>
                {money(data.totals.captured - data.totals.refunded)}
              </strong>
              <span>Net captured before processing costs</span>
            </article>
          </div>
        </details>
        <section className="pro-panel pro-bookings-list-panel">
          <BookingNavigation
            view={options.view}
            base="/professional/bookings"
            after={Boolean(options.after)}
            next={data.page.next}
          >
            <BookingList
              bookings={data.page.bookings}
              professional
              arrivals={data.arrivals}
            />
          </BookingNavigation>
        </section>
      </main>
    </div>
  );
}
