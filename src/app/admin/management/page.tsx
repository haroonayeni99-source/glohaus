import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withOwner } from "@/modules/admin/repository";
import { AdminManagement } from "@/components/admin-management";
import {
  adminDelegationReady,
  type AdminManagementData,
} from "@/modules/admin-permissions/management";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Admin Management",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/management");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const data = await withOwner(async (db) => {
    const ready = (
      await db.query<{ ready: boolean }>(
        "SELECT to_regprocedure('beauty.owner_admin_management()') IS NOT NULL AS ready",
      )
    ).rows[0].ready;
    if (!ready) return null;
    return (
      await db.query<{ data: AdminManagementData }>(
        "SELECT beauty.owner_admin_management() AS data",
      )
    ).rows[0].data;
  }).catch(() => null);
  return (
    <main id="main" className="public-info-page">
      <a href="/admin">Owner dashboard</a>
      <h1>Admin Management</h1>
      {data ? (
        <AdminManagement data={data} enabled={adminDelegationReady()} />
      ) : (
        <p>Admin Management is awaiting its recovery-safe database release.</p>
      )}
    </main>
  );
}
