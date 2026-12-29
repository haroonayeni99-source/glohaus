import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withOwner } from "@/modules/admin/repository";
import { AccessMessage } from "@/components/access-message";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Payout source reconciliation",
  robots: { index: false, follow: false },
};
type Row = {
  kind: string;
  payout_id: string;
  requested_pence: number;
  bank_amount_pence: number;
  withdrawal_fee_pence: number;
  attributed_pence: number;
  attribution: string;
  provider_transfer_id: string | null;
  provider_payout_id: string | null;
  bank_status: string;
  sources: {
    marketplace: string;
    originalId: string;
    amountPence: number;
    releaseTransactionId?: string;
    evidence?: string;
  }[];
};
const money = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(
    n / 100,
  );
export default async function Page() {
  if (process.env.PAYOUT_SOURCE_ALLOCATION_ENABLED !== "true") notFound();
  const access = await pageAccount("admin", "/admin/payout-sources");
  if (!access.account)
    return (
      <AccessMessage code={access.error} returnTo="/admin/payout-sources" />
    );
  if (!access.account.roles.includes("owner")) notFound();
  const rows = await withOwner(
    async (db) =>
      (
        await db.query<{ data: Row[] }>(
          "SELECT beauty.owner_payout_source_reconciliation() AS data",
        )
      ).rows[0].data,
  );
  return (
    <main id="main" style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
      <h1>Payout source reconciliation</h1>
      <p>
        Showing up to 200 withdrawals across service, product and Academy
        marketplaces. Source attribution and provider payout status are separate
        checks. Provider status is not independent bank-statement confirmation.
        Legacy mixed pools and missing exact provider membership remain
        unconfirmed. Allocation records create no balances, fees, transfers or
        recovery rights.
      </p>
      <a href="/admin/resolution-centre">Resolution Centre</a>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Withdrawal</th>
              <th>Source attribution</th>
              <th>Provider payout evidence</th>
              <th>Original sources</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.kind}:${row.payout_id}`}>
                <td>
                  {row.kind}
                  <br />
                  {row.payout_id}
                  <br />
                  {money(row.requested_pence)} reserved
                  <br />
                  {money(row.bank_amount_pence)} bank payout
                  <br />
                  {money(row.withdrawal_fee_pence)} existing withdrawal fee
                </td>
                <td>
                  {row.attribution}
                  <br />
                  {money(row.attributed_pence)} attributed
                </td>
                <td>
                  {row.bank_status}
                  <br />
                  Transfer: {row.provider_transfer_id ?? "unconfirmed"}
                  <br />
                  Payout: {row.provider_payout_id ?? "unconfirmed"}
                </td>
                <td>
                  <ul>
                    {row.sources.map((source) => (
                      <li key={`${source.marketplace}:${source.originalId}`}>
                        {source.marketplace} {source.originalId}:{" "}
                        {money(source.amountPence)}
                        <br />
                        {source.releaseTransactionId
                          ? `Release journal ${source.releaseTransactionId}`
                          : source.evidence}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
