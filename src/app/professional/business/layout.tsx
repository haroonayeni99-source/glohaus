import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { AccessMessage } from "@/components/access-message";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  if (!businessSuiteReady(access.account.professionalId!)) notFound();
  return (
    <div className="pro-app pro-business-workspace">
      <ProfessionalNavigation
        active="more"
        displayName={access.account.displayName}
        professionalId={access.account.professionalId}
      />
      {children}
    </div>
  );
}
