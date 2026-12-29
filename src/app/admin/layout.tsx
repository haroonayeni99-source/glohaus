import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { headers } from "next/headers";
import { safeReturnTo } from "@/lib/return-to";
import { Suspense } from "react";
import { OwnerWorkspaceHeader } from "@/components/owner-workspace-header";
import { OwnerAdminSearch } from "@/components/owner-admin-search";
import { adminOverview } from "@/modules/admin/repository";
import { LoadingDots } from "@/components/loading-dots";
async function Search() {
  const data = await adminOverview().catch(() => null);
  if (!data) return <a href="/admin">Reload account search</a>;
  return (
    <OwnerAdminSearch
      users={data.users}
      professionals={(data.professionalTrust ?? []).map((pro) => ({
        id: pro.id,
        business_name: pro.business_name,
      }))}
      bookings={(data.bookings ?? []).map((booking) => ({
        id: booking.id,
        service_name: booking.service_name,
        professional_name: booking.professional_name,
        customer_name: booking.customer_name,
      }))}
    />
  );
}
import { pageAccount } from "@/lib/page-access";
import { AdminNavigation } from "@/components/admin-navigation";
import { NavigationContent } from "@/components/persistent-navigation";
import { AccessMessage } from "@/components/access-message";
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const requested = safeReturnTo((await headers()).get("x-glohaus-pathname"), "/admin");
  const returnTo = /^\/admin(?:[/?#]|$)/.test(requested) ? requested : "/admin";
  const access = await pageAccount("admin", returnTo);
  if (!access.account) return <AccessMessage code={access.error} returnTo={returnTo} />;
  return (
    <div className="admin-workspace admin-persistent-workspace">
      <AdminNavigation account={access.account} delegated={adminDelegationReady() && !access.account.roles.includes("owner")} resolutionEnabled={process.env.RESOLUTION_CENTRE_ENABLED === "true"} />
      <div className="admin-persistent-content">
        <OwnerWorkspaceHeader
          account={access.account}
          search={
            <Suspense fallback={<LoadingDots />}>
              {(!adminDelegationReady() || access.account.roles.includes("owner")) && <Search />}
            </Suspense>
          }
        />
        <NavigationContent>{children}</NavigationContent>
      </div>
    </div>
  );
}
