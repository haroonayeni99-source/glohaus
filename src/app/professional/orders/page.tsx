export const dynamic = "force-dynamic";

import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { ProductOrderList } from "@/components/product-order-list";
import { professionalProductOrders } from "@/modules/shop/repository";

export const metadata = { title: "Shop orders · GLOHAUS PRO" };

export default async function ProfessionalOrdersPage() {
  const result = await pageAccount("professional");
  if (!result.account)
    return (
      <div className="standalone-message">
        <AccessMessage code={result.error} />
      </div>
    );

  let orders;
  try {
    orders = await withIdentity(result.account.authId, (db) =>
      professionalProductOrders(db, result.account.professionalId!),
    );
  } catch (error) {
    console.error("Professional Shop orders unavailable", {
      type: error instanceof Error ? error.name : "UnknownError",
    });
    return (
      <div className="pro-app">
        <ProfessionalNavigation
          active="more"
          displayName={result.account.displayName}
          professionalId={result.account.professionalId}
        />
        <main id="main" className="pro-main pro-management-page product-orders-page">
          <AccessMessage code="UNAVAILABLE" />
        </main>
      </div>
    );
  }

  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="more"
        displayName={result.account.displayName}
        professionalId={result.account.professionalId}
      />
      <main
        id="main"
        className="pro-main pro-management-page product-orders-page"
      >

        <h1>Orders</h1>
        <p className="pro-page-lead">Manage paid orders, dispatch tracking and pre-shipment refund requests.</p>
        <ProductOrderList initialOrders={orders} mode="professional" />
      </main>
    </div>
  );
}
