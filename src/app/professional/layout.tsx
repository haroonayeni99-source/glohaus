import { pageAccount } from "@/lib/page-access";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { NavigationContent } from "@/components/persistent-navigation";
import { AccessMessage } from "@/components/access-message";
export default async function ProfessionalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const result = await pageAccount("professional");
  if (!result.account) return <AccessMessage code={result.error} />;
  return (
    <div className="pro-app pro-persistent-workspace">
      <ProfessionalNavigation
        active="dashboard"
        displayName={result.account.displayName}
        professionalId={result.account.professionalId}
      />
      <NavigationContent>{children}</NavigationContent>
    </div>
  );
}
