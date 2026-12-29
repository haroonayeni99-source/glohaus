import { withAccount } from "@/lib/api-account";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import type { AdminPermission } from "@/modules/admin-permissions/policy";
import type { AdminApplicationWorkbench } from "@/modules/admin-permissions/workbench";
import { AdminApplicationWorkbenchView } from "@/components/admin-application-workbench";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Admin workbench",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/workspace");
  if (!access.account) return <AccessMessage code={access.error} />;
  if (!adminDelegationReady())
    return (
      <main id="main">
        <h1>Admin workbench</h1>
        <p>Delegated access is awaiting verified activation.</p>
      </main>
    );
  const permissions = await withAccount("admin", async (db) => {
    await db.query("SELECT set_config('app.admin_verified','true',true)");
    return (
      await db.query<{ permissions: AdminPermission[] }>(
        "SELECT beauty.my_admin_capabilities() AS permissions",
      )
    ).rows[0].permissions;
  }).catch(() => null);
  const data = permissions?.includes("applications.view")
    ? await withAdminCapability(
        "applications.view",
        undefined,
        false,
        async (db) =>
          (
            await db.query<{ data: AdminApplicationWorkbench }>(
              "SELECT beauty.admin_application_overview() AS data",
            )
          ).rows[0].data,
      ).catch(() => null)
    : permissions
      ? { permissions, requests: [], history: [] }
      : null;
  return (
    <main id="main" className="public-info-page">
      <h1>Admin workbench</h1>
      {access.account.roles.includes("owner") && (
        <a href="/admin">Owner dashboard</a>
      )}
      {data ? (
        <AdminApplicationWorkbenchView data={data} />
      ) : (
        <p>
          Your account does not currently have application-review access.
          Contact the Owner if this permission is needed.
        </p>
      )}
    </main>
  );
}
