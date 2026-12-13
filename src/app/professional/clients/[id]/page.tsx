import "@/components/professional-business/business.css";
import Link from "next/link";
import { z } from "zod";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { ClientNotes } from "@/components/professional-business/forms";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { clientRecord } from "@/modules/professional-business/repository";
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
        "SELECT slug FROM beauty.professional_profiles WHERE id=$1",
        [a.professionalId],
      )
    ).rows[0];
    return { ...record, slug: profile.slug };
  }).catch(() => null);
  if (!data) notFound();
  return (
    <div className="pro-app">
      <ProfessionalNavigation active="clients" displayName={a.displayName} />
      <main id="main" className="pro-main pro-management-page professional-business-page">
        <Link href="/professional/clients">← Your clients</Link>
        <h1>Private client record</h1>
        <ClientNotes
          id={id}
          note={data.notes.note}
          version={data.notes.version}
        />
        <section>
          <h2>Appointment and treatment history</h2>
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
              {data.slug && (
                <>
                  {" "}
                  ·{" "}
                  <Link href={`/p/${data.slug}?service=${b.service_id}`}>
                    Booking link for this service
                  </Link>
                </>
              )}
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
