import { bookingPageChrome } from "@/lib/booking-page-chrome";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { CommunicationShell } from "@/components/communication-shell";
import { AccessMessage } from "@/components/access-message";
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { result, professional } = await bookingPageChrome(id);
  if (!result.account) return <AccessMessage code={result.error} />;
  return (
    <CommunicationShell
      messages={false}
      customerActive="bookings"
      canUseProfessional={professional}
      professionalMode={professional}
      professionalNavigation={
        <ProfessionalNavigation
          active="bookings"
          displayName={result.account.displayName}
          professionalId={result.account.professionalId}
        />
      }
    >
      {children}
    </CommunicationShell>
  );
}
