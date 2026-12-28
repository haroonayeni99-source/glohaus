import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { DigitalProductsManager } from "@/components/digital-products-manager";
import { digitalDeliveryReady } from "@/modules/shop/digital";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Digital products · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
export default async function Page() {
  if (!digitalDeliveryReady()) notFound();
  const access = await pageAccount(
    "professional",
    "/professional/products/digital",
  );
  if (!access.account)
    return (
      <AccessMessage
        code={access.error}
        returnTo="/professional/products/digital"
      />
    );
  return (
    <main id="main" style={{ maxWidth: 900, margin: "0 auto", padding: 24 }}>
      <DigitalProductsManager />
    </main>
  );
}
