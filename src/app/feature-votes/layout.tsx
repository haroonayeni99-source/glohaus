import { pageAccount } from "@/lib/page-access";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { CommunicationShell } from "@/components/communication-shell";
import { AccessMessage } from "@/components/access-message";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const result = await pageAccount();
  if (!result.account) return <AccessMessage code={result.error} />;
  return (
    <CommunicationShell
      messages={false}
      canUseProfessional={result.account.roles.includes("professional")}
      professionalMode
      professionalNavigation={
        <ProfessionalNavigation
          active="more"
          displayName={result.account.displayName}
          professionalId={result.account.professionalId}
        />
      }
    >
      {children}
    </CommunicationShell>
  );
}
