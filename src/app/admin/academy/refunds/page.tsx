import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { academyPaymentsReady } from "@/modules/academy/payments";
import {
  AdminAcademyRefunds,
  type AcademyRefundCase,
} from "@/components/admin-academy-refunds";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy refund review",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/academy/refunds");
  if (!access.account) return <AccessMessage code={access.error} />;
  const data = adminDelegationReady()
    ? await withAdminCapability(
        "refunds.authorise",
        undefined,
        false,
        async (db) =>
          (
            await db.query<{ data: AcademyRefundCase[] }>(
              "SELECT beauty.academy_refund_authority_queue() AS data",
            )
          ).rows[0].data,
      ).catch(() => null)
    : null;
  return (
    <main id="main" className="public-info-page">
      <a href="/admin/workspace">Admin workspace</a>
      <h1>Academy refund review</h1>
      {data ? (
        <AdminAcademyRefunds
          cases={data}
          enabled={
            process.env.ADMIN_ACADEMY_REFUND_AUTHORITY_ENABLED === "true" &&
            academyPaymentsReady()
          }
        />
      ) : (
        <p>
          This workflow is awaiting its verified database and permission
          release.
        </p>
      )}
    </main>
  );
}
