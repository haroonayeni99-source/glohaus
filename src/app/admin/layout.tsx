import { Suspense } from "react";
import { OwnerWorkspaceHeader } from "@/components/owner-workspace-header";
import { OwnerAdminSearch } from "@/components/owner-admin-search";
import { adminOverview } from "@/modules/admin/repository";
import { LoadingDots } from "@/components/loading-dots";
async function Search() {
  try {
    const data = await adminOverview();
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
  } catch {
    return <a href="/admin">Reload account search</a>;
  }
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
  const access = await pageAccount("admin", "/admin");
  if (!access.account) return <AccessMessage code={access.error} />;
  return (
    <div className="admin-workspace admin-persistent-workspace">
      <AdminNavigation account={access.account} />
      <div className="admin-persistent-content">
        <OwnerWorkspaceHeader
          account={access.account}
          search={
            <Suspense fallback={<LoadingDots />}>
              <Search />
            </Suspense>
          }
        />
        <NavigationContent>{children}</NavigationContent>
      </div>
    </div>
  );
}
