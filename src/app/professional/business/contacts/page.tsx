import { money } from "@/modules/professionals/domain";
import "@/components/professional-business/business.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { contactList } from "@/modules/professional-business/operations-repository";
import {
  ContactEntry,
  EditContact,
  ContactsImport,
  ArchiveContact,
} from "@/components/professional-business/operations-forms";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Private contact directory · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  if (!businessSuiteReady(a.professionalId!)) notFound();
  const p = await searchParams,
    q = typeof p.q === "string" ? p.q.slice(0, 120) : "";
  const rows = await withIdentity(a.authId, (db) =>
    contactList(db, a.professionalId!, q),
  );
  return (
    <main id="main" className="pro-main pro-management-page professional-business-page">
      <Link href="/professional/business">← Business workspace</Link>
      <h1>Your private contact directory</h1>
      <p>
        Manual contacts are separate from GLOHAUS customer accounts and booking
        history. Records are visible only to your professional account. No
        messages, invitations or marketing permissions are created.
      </p>
      <Link href="/professional/clients">
        View clients with GLOHAUS appointments
      </Link>
      <details className="admin-detail-card">
        <summary>Add a contact</summary>
        <ContactEntry />
      </details>
      <details className="admin-detail-card">
        <summary>Import a client CSV</summary>
        <ContactsImport />
      </details>
      <form method="get" className="editor-form">
        <label>
          Search contacts
          <input name="q" defaultValue={q} maxLength={120} />
        </label>
        <button className="button">Search</button>
      </form>
      <a
        className="button"
        href={`/api/v1/professional/business/contacts?format=csv&q=${encodeURIComponent(q)}`}
      >
        Export matching contacts CSV
      </a>
      <p>
        Exports include private contact details and notes. Store downloads
        securely. Up to 10,000 active contacts can be exported.
      </p>
      {rows.slice(0, 100).map((r) => (
        <article
          className="admin-detail-card"
          style={{ padding: 20, marginTop: 16 }}
          key={r.id}
        >
          <h2>{r.name}</h2>
          <p>
            {r.email || "No email supplied"} · {r.phone || "No phone supplied"}
          </p>
          {r.note && <p style={{ whiteSpace: "pre-wrap" }}>{r.note}</p>}
          <EditContact contact={r} key={`${r.id}-${r.version}`} />
          <p>
            Professional-recorded external receipts:{" "}
            {money(Number(r.recorded_receipts_pence))}. Not Stripe-verified.{" "}
            <Link href={`/professional/business/settlements?contact=${r.id}`}>
              Review this contact’s receipt records
            </Link>
            .
          </p>
          <ArchiveContact id={r.id} />
        </article>
      ))}
      {!rows.length && <p>No matching private contacts.</p>}
      {rows.length > 100 && (
        <p>
          Showing the first 100 matches. Use search to narrow the directory.
        </p>
      )}
    </main>
  );
}
