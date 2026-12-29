import { OwnerServiceAdjudication } from "@/components/owner-service-adjudication";
import { OwnerProductAdjudication } from "@/components/owner-product-adjudication";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { PaymentComplaintHolds } from "@/components/payment-complaint-holds";
import { ResolutionCentre } from "@/components/resolution-centre";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Resolution Centre",
  robots: { index: false, follow: false },
};
export default async function Page() {
  if (process.env.RESOLUTION_CENTRE_ENABLED !== "true") notFound();
  const access = await pageAccount("admin", "/admin/resolution-centre");
  if (!access.account)
    return (
      <AccessMessage code={access.error} returnTo="/admin/resolution-centre" />
    );
  if (!access.account.roles.includes("owner")) notFound();
  return (
    <main id="main" style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
      <nav aria-label="Financial resolution queues">
        {process.env.PAYOUT_SOURCE_ALLOCATION_ENABLED === "true" && (
          <a href="/admin/payout-sources">Payout source reconciliation</a>
        )}
        <a href="/admin#refund-appeals">Service refund appeals</a>
        {process.env.ADMIN_REFUND_AUTHORITY_ENABLED === "true" && (
          <>
            <a href="/admin/product-refunds">Product refunds</a>
            <a href="/admin/academy/refunds">Academy refunds</a>
          </>
        )}
      </nav>
      <ResolutionCentre owner />
      {process.env.OWNER_ADJUDICATED_SERVICE_REFUNDS_ENABLED === "true" &&
        process.env.MARKETPLACE_COMPLAINT_HOLDS_ENABLED === "true" && (
          <OwnerServiceAdjudication />
        )}
      {process.env.OWNER_ADJUDICATED_PRODUCT_REFUNDS_ENABLED === "true" &&
        process.env.MARKETPLACE_COMPLAINT_HOLDS_ENABLED === "true" && (
          <OwnerProductAdjudication />
        )}
      {process.env.MARKETPLACE_COMPLAINT_HOLDS_ENABLED === "true" && (
        <PaymentComplaintHolds owner />
      )}
    </main>
  );
}
