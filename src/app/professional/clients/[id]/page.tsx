import "@/components/professional-business/business.css";
import Link from "@/components/branded-link";
import { z } from "zod";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { ClientNotes } from "@/components/professional-business/forms";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { clientRecord } from "@/modules/professional-business/repository";
import { money } from "@/modules/professionals/domain";
export const dynamic = "force-dynamic";
export const metadata = { title: "Private client record · GLOHAUS PRO" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account,
    { id } = await params;
  if (!z.uuid().safeParse(id).success || !businessSuiteReady(a.professionalId!))
    notFound();
  const data = await withIdentity(a.authId, async (db) => {
    const record = await clientRecord(db, a.professionalId!, id);
    const profile = (
      await db.query<{ slug: string | null }>(
        "SELECT slug FROM beauty.public_professionals WHERE id=$1",
        [a.professionalId],
      )
    ).rows[0];
    const serviceIds = [
      ...new Set(
        record.history
          .map((b) => String(b.service_id))
          .filter((value) => z.uuid().safeParse(value).success),
      ),
    ];
    const services = serviceIds.length
      ? (
          await db.query<{ id: string }>(
            "SELECT id FROM beauty.public_services WHERE professional_id=$1 AND id=ANY($2::uuid[])",
            [a.professionalId, serviceIds],
          )
        ).rows
      : [];
    return {
      ...record,
      slug: profile?.slug || null,
      bookable: new Set(services.map((s) => s.id)),
    };
  }).catch(() => null);
  if (!data) notFound();
  return (
    <div className="pro-app">
      <ProfessionalNavigation active="clients" displayName={a.displayName} professionalId={a.professionalId} />
      <main
        id="main"
        className="pro-main pro-management-page professional-business-page"
      >
        <Link href="/professional/clients">← Your clients</Link>
        <h1>Private client record</h1><p><Link href="/professional/business/controls">Manage trusted-client preferences</Link> · <Link href="/professional/business/settlements">Review service settlements and direct payments</Link></p>
        <p>
          All recorded payments with your business:{" "}
          {money(Number(data.spending.captured_pence))} captured ·{" "}
          {money(Number(data.spending.refunded_pence))} refunded ·{" "}
          {money(
            Number(data.spending.captured_pence) -
              Number(data.spending.refunded_pence),
          )}{" "}
          net captured across {data.spending.paid_appointments} appointments
          with captured payments. Includes customer booking fees; excludes
          payments outside GLOHAUS.
        </p>
        <p>
          Recorded payments in the displayed history:{" "}
          {money(
            data.history.reduce(
              (sum, b) => sum + Number(b.captured_pence || 0),
              0,
            ),
          )}{" "}
          captured ·{" "}
          {money(
            data.history.reduce(
              (sum, b) => sum + Number(b.refunded_pence || 0),
              0,
            ),
          )}{" "}
          refunded. These include any customer booking fees and exclude payments
          outside GLOHAUS.
        </p>
        <p>Separately recorded receipts linked to this client’s GLOHAUS appointments: {money(Number(data.directReceipts.amount_pence))}. These are entered by your business, not verified by Stripe, and may include unallocated receipts. <Link href="/professional/business/settlements">Review settlement allocations</Link>.</p>
        <ClientNotes
          id={id}
          note={data.notes.note}
          version={data.notes.version}
          updatedAt={data.notes.updated_at}
        />
        <section>
          <h2>Appointment and treatment history</h2>
          <p>
            Showing up to 100 recent appointments with your business. These
            counts describe the displayed history, not this client’s activity
            with other professionals.
          </p>
          <p>
            {data.history.filter((b) => b.status === "completed").length}{" "}
            completed ·{" "}
            {data.history.filter((b) => b.status === "cancelled").length}{" "}
            cancelled ·{" "}
            {data.history.filter((b) => b.status === "no_show").length} recorded
            no-shows
          </p>
          <p>
            Consultation and patch-test statuses come from the existing booking
            preparation records. A tick is a recorded status, not a clinical
            judgement. Open the booking for its consent-based preparation and
            service records.
          </p>
          {data.history.map((b) => (
            <article
              className="admin-detail-card"
              style={{ padding: 20, marginTop: 16 }}
              key={String(b.id)}
            >
              <h3>{String(b.service_name)}</h3>
              <p>
                {new Intl.DateTimeFormat("en-GB", {
                  timeZone: "Europe/London",
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(String(b.starts_at)))}{" "}
                · {String(b.status)}
              </p>
              <p>
                Consultation recorded: {b.consultation_done ? "Yes" : "No"} ·
                Patch test recorded: {b.patch_test_done ? "Yes" : "No"}
              </p>
              <Link href={`/account/bookings/${b.id}`}>Open appointment</Link>
              {" · "}
              <Link
                href={`/api/v1/professional/business/booking-record/${b.id}?format=pdf`}
              >
                Download private evidence PDF
              </Link>
              {data.slug && data.bookable.has(String(b.service_id)) ? (
                <>
                  {" "}
                  ·{" "}
                  <Link
                    href={`/p/${encodeURIComponent(data.slug)}?service=${encodeURIComponent(String(b.service_id))}#services`}
                  >
                    Booking link for this service
                  </Link>
                </>
              ) : (
                <p>This service is not currently available to rebook online.</p>
              )}
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
