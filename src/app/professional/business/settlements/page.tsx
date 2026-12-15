import "@/components/professional-business/business.css";
import Link from "next/link";
import { z } from "zod";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { bookingSettlement } from "@/modules/professional-business/final-repository";
import {
  RecordPayment,
  VoidRecordedPayment,
} from "@/components/professional-business/final-forms";
import { money } from "@/modules/professionals/domain";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Off-platform payment records · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ booking?: string; contact?: string }>;
}) {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  if (!businessSuiteReady(a.professionalId!)) notFound();
  const q = await searchParams;
  const id = z.uuid().safeParse(q.booking);
  const contact = z.uuid().safeParse(q.contact);
  const data = await withIdentity(a.authId, async (db) => ({
    selectedContact: contact.success
      ? (
          await db.query<{ id: string; name: string }>(
            "SELECT id,name FROM beauty.professional_contacts WHERE id=$1 AND professional_id=$2",
            [contact.data, a.professionalId],
          )
        ).rows[0]
      : null,
    contacts: (
      await db.query<{ id: string; name: string }>(
        "SELECT id,name FROM beauty.professional_contacts WHERE professional_id=$1 AND NOT archived ORDER BY name LIMIT 500",
        [a.professionalId],
      )
    ).rows,
    external: (
      await db.query<{
        id: string;
        amount_pence: number;
        description: string;
        received_on: string;
        voided: boolean;
      }>(
        "SELECT r.id,r.amount_pence,r.description,r.received_on::text,v.payment_id IS NOT NULL AS voided FROM beauty.professional_recorded_payments r LEFT JOIN beauty.professional_payment_voids v ON v.payment_id=r.id WHERE r.professional_id=$1 AND r.booking_id IS NULL AND ($2::uuid IS NULL OR r.contact_id=$2) ORDER BY r.recorded_at DESC LIMIT 100",
        [a.professionalId, contact.success ? contact.data : null],
      )
    ).rows,
    bookings: (
      await db.query<{
        id: string;
        service_name: string;
        customer_name: string;
        starts_at: string;
      }>(
        "SELECT id,service_name,customer_name,starts_at FROM beauty.bookings WHERE professional_id=$1 AND status IN('confirmed','completed','cancelled','no_show') ORDER BY starts_at DESC LIMIT 200",
        [a.professionalId],
      )
    ).rows,
    settlement: id.success ? await bookingSettlement(db, id.data) : null,
  }));
  if (contact.success && !data.selectedContact) notFound();
  const contacts =
    data.selectedContact &&
    !data.contacts.some((c) => c.id === data.selectedContact?.id)
      ? [data.selectedContact, ...data.contacts]
      : data.contacts;
  const s = data.settlement;
  return (
    <main id="main" className="pro-main pro-management-page professional-business-page">
      <Link href="/professional/business">← Business workspace</Link>
      <h1>Payments received outside GLOHAUS</h1>
      <p>
        Record cash, bank transfers or external card payments you actually
        received. These private bookkeeping entries are professional-recorded,
        not Stripe-verified. They do not create a payment, change Stripe
        balances, change platform fees or authorise a refund.
      </p>
      <details className="admin-detail-card">
        <summary>Record a receipt not linked to a GLOHAUS appointment</summary>
        <RecordPayment
          bookingId={null}
          maximum={null}
          contacts={contacts}
          defaultContactId={contact.success ? contact.data : undefined}
        />
      </details>
      <details className="admin-detail-card">
        <summary>
          {data.selectedContact
            ? `External receipts for ${data.selectedContact.name}`
            : "Recent external receipts"}
        </summary>
        {data.external.map((r) => (
          <article key={r.id}>
            <p>
              {r.received_on} · {r.description} · {money(r.amount_pence)} ·{" "}
              {r.voided ? "Voided" : "Professional-recorded external receipt"}
            </p>
            {!r.voided && <VoidRecordedPayment id={r.id} />}
          </article>
        ))}
        {!data.external.length && <p>No external receipts recorded.</p>}
      </details>
      <h2>Payments linked to GLOHAUS appointments</h2>
      <form className="editor-form" method="get">
        <label>
          Appointment
          <select
            name="booking"
            required
            defaultValue={id.success ? id.data : ""}
          >
            <option value="" disabled>
              Choose an appointment
            </option>
            {data.bookings.map((b) => (
              <option value={b.id} key={b.id}>
                {b.customer_name} · {b.service_name} ·{" "}
                {new Date(b.starts_at).toLocaleDateString("en-GB", {
                  timeZone: "Europe/London",
                })}
              </option>
            ))}
          </select>
        </label>
        <button className="button">View settlement record</button>
      </form>
      {s && (
        <>
          <h2>Service settlement</h2>
          <p>
            Service value {money(s.serviceValuePence)} · Stripe-verified service
            payment{" "}
            {s.stripeVerifiedServicePence === null
              ? "Requires reconciliation"
              : money(s.stripeVerifiedServicePence)}{" "}
            · Professional-recorded receipts{" "}
            {money(s.professionallyRecordedPence)}.
          </p>
          <p>
            Outstanding service balance:{" "}
            {s.outstandingPence === null
              ? "Unknown — refunds, disputes or missing quote allocation require reconciliation."
              : money(s.outstandingPence)}
            . Customer booking fees are excluded from the service payment.
          </p>
          {
            <RecordPayment
              key={`${s.bookingId}-${s.professionallyRecordedPence}`}
              bookingId={s.bookingId}
              maximum={s.outstandingPence}
            />
          }
          <h2>Professional-recorded entries</h2>
          {s.records.map((r) => (
            <article className="admin-detail-card" key={r.id}>
              <p>
                {r.received_on} · {r.method} · {money(r.amount_pence)} ·{" "}
                {r.voided
                  ? "Voided"
                  : r.apply_to_balance
                    ? "Professional-recorded, applied to service balance"
                    : "Professional-recorded, unallocated"}
              </p>
              <p>{r.note}</p>
              {r.voided ? (
                <p>Void reason: {r.voidReason}</p>
              ) : (
                <VoidRecordedPayment id={r.id} />
              )}
            </article>
          ))}
          {!s.records.length && (
            <p>No off-platform entries for this booking.</p>
          )}
        </>
      )}
    </main>
  );
}
