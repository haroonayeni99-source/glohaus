import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { AdminProductRefund } from "@/components/admin-product-refund";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Product refunds",
  robots: { index: false, follow: false },
};
type Row = {
  id: string;
  professional_name: string;
  total_pence: number;
  status: string;
  refund_status: string | null;
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/product-refunds");
  if (!access.account) return <AccessMessage code={access.error} />;
  if (
    !adminDelegationReady() ||
    process.env.ADMIN_REFUND_AUTHORITY_ENABLED !== "true"
  )
    return (
      <main id="main" className="public-info-page">
        <a href="/admin">Admin workspace</a>
        <h1>Product refunds</h1>
        <p>
          Delegated refund processing is awaiting its verified financial
          release.
        </p>
      </main>
    );
  const rows = await withAdminCapability(
    "refunds.authorise",
    undefined,
    false,
    async (db) =>
      (
        await db.query<{ data: Row[] }>(
          "SELECT beauty.admin_product_refund_queue() AS data",
        )
      ).rows[0].data,
  ).catch(() => null);
  return (
    <main id="main" className="public-info-page">
      <a href="/admin">Admin workspace</a>
      <h1>Product refunds</h1>
      <p>
        Latest 100 eligible orders and recorded administrative refund decisions.
        This view does not represent complete payment history.
      </p>
      {rows ? (
        rows.length ? (
          rows.map((o) => (
            <article key={o.id}>
              <h2>{o.professional_name}</h2>
              <p>
                Order {o.id} · £{(o.total_pence / 100).toFixed(2)} ·{" "}
                {o.refund_status ?? o.status}
              </p>
              {!o.refund_status || o.refund_status === "queued" ? (
                <AdminProductRefund orderId={o.id} />
              ) : (
                <p>
                  Check the recorded payment status before taking further
                  action.
                </p>
              )}
            </article>
          ))
        ) : (
          <p>No eligible product refunds.</p>
        )
      ) : (
        <p>Refund records are unavailable or access is not granted.</p>
      )}
    </main>
  );
}
