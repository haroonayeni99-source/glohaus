import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { LegalAcceptanceForm } from "@/components/legal-acceptance-form";
import { legalAcceptanceEnabled } from "@/modules/legal/acceptance";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Legal acceptance",
  robots: { index: false, follow: false },
};
export default async function Page() {
  if (!legalAcceptanceEnabled()) notFound();
  const a = await pageAccount();
  if (!a.account) return <AccessMessage code={a.error} />;
  return (
    <main id="main" className="policy-page">
      <h1>Review terms</h1>
      <LegalAcceptanceForm
        professional={a.account.roles.includes("professional")}
      />
    </main>
  );
}
