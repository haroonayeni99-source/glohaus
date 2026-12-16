import { ContextHelp } from "./context-help";
import "@/components/professional-business/business.css";
import Link from "@/components/branded-link";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import {
  TrustSettings,
  TrustedClient,
} from "@/components/professional-business/final-forms";

export async function TrustControlsView({
  protection = false,
}: {
  protection?: boolean;
}) {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  if (!businessSuiteReady(a.professionalId!)) notFound();
  const data = await withIdentity(a.authId, async (db) => ({
    settings: (
      await db.query<{
        enabled: boolean;
        minimum_completed: number;
        maximum_price_pence: number;
      }>(
        "SELECT * FROM beauty.professional_trust_settings WHERE professional_id=$1",
        [a.professionalId],
      )
    ).rows[0],
    clients: (
      await db.query<{
        customer_id: string;
        customer_name: string;
        enabled: boolean;
        expires_at: string | null;
      }>(
        "SELECT DISTINCT ON(b.customer_id) b.customer_id,b.customer_name,coalesce(t.enabled AND t.expires_at>now(),false) AS enabled,t.expires_at FROM beauty.bookings b LEFT JOIN beauty.professional_trusted_clients t ON t.professional_id=b.professional_id AND t.customer_id=b.customer_id WHERE b.professional_id=$1 AND b.status IN('confirmed','completed','cancelled','no_show') ORDER BY b.customer_id,b.starts_at DESC LIMIT 200",
        [a.professionalId],
      )
    ).rows,
  }));
  return (
    <main
      id="main"
      className="pro-main pro-management-page professional-business-page"
    >
      <Link href="/professional/business">← Business workspace</Link>
      <h1>{protection ? "No-show protection" : "Trusted clients"}</h1>
      {protection && (
        <>
          <p>
            Review booking policies, record attendance and keep actual
            appointment evidence.
          </p>
          <nav
            className="pro-business-sections"
            aria-label="Booking protection tools"
          >
            <Link href="/professional/policies">
              <strong>Deposits and cancellation periods</strong>
              <span>Review existing professional policy controls.</span>
            </Link>
            <Link href="/professional/bookings">
              <strong>Attendance and appointment evidence</strong>
              <span>
                Record attendance, review appointments and download private
                evidence.
              </span>
            </Link>
            <Link href="/professional/settings/notifications">
              <strong>Reminders</strong>
              <span>Review your notification preferences.</span>
            </Link>
          </nav>
          <h2>Trusted-client deposit controls</h2>
        </>
      )}
      <p>
        This optional exemption waives the professional’s discretionary security
        deposit. The existing mandatory commission advance still counts toward
        the service price, and the booking fee still applies. Rates and legal
        cancellation rights do not change.
      </p>
      <p>
        Mandatory full payment always takes priority. An exemption requires a
        positive commission advance.
      </p>
      <ContextHelp title="Client eligibility">
        {" "}
        <p>
          Clients must have the required paid completed visits, an unexpired
          trust preference, no recent no-show, no unresolved or lost payment
          dispute and no client block. Mandatory full payment, starter
          restrictions and customer-chosen full payment always take priority. An
          exemption is unavailable where the financial contract cannot support
          it, including a zero commission advance.
        </p>
      </ContextHelp>
      <TrustSettings
        enabled={data.settings?.enabled || false}
        minimum={data.settings?.minimum_completed || 3}
        maximum={data.settings?.maximum_price_pence || 50000}
      />
      <h2>Client preferences</h2>
      <p>
        Existing bookings and policy snapshots are unchanged. Revoking trust
        affects new bookings. Showing up to 200 clients.
      </p>
      {data.clients.map((c) => (
        <details
          key={`${c.customer_id}-${c.expires_at}-${c.enabled}`}
          className="admin-detail-card"
        >
          <summary>{c.customer_name}</summary>
          <p>
            {c.expires_at
              ? `Preference expires ${new Date(c.expires_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}.`
              : "No trust preference saved."}
          </p>
          <TrustedClient id={c.customer_id} enabled={c.enabled} />
          <Link href={`/professional/clients/${c.customer_id}`}>
            Open private client record
          </Link>
        </details>
      ))}
      {!data.clients.length && (
        <p>
          No existing clients yet. Imported contacts do not qualify as completed
          visits.
        </p>
      )}
    </main>
  );
}
