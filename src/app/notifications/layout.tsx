import { pageAccount } from "@/lib/page-access";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { CommunicationShell } from "@/components/communication-shell";
import { AccessMessage } from "@/components/access-message";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await pageAccount();
  if (!access.account) return <AccessMessage code={access.error} />;
  return (
    <CommunicationShell
      messages={false}
      canUseProfessional={access.account.roles.includes("professional")}
      professionalNavigation={
        <ProfessionalNavigation
          active="more"
          displayName={access.account.displayName}
          professionalId={access.account.professionalId}
        />
      }
    >
      {children}
    </CommunicationShell>
  );
}
