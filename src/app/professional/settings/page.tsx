import { AccountControls } from "@/components/account-controls";
import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { professionalSections } from "@/modules/professional-business/navigation";
export const dynamic = "force-dynamic";
export default async function Page() {
  const a = await pageAccount("professional");
  if (!a.account) return <AccessMessage code={a.error} />;
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="more"
        displayName={a.account.displayName}
        professionalId={a.account.professionalId}
      />
      <main id="main" className="pro-main pro-management-page">
        <h1>Settings</h1>
        <nav className="pro-settings-grid" aria-label="Professional settings">
          {process.env.REBOOKING_CONTROLS_ENABLED === "true" && <Link href="/professional/settings/rebooking">Rebooking reminders<span aria-hidden>→</span></Link>}
          {professionalSections(false)[7].children.map((x) => (
            <Link href={x.href} key={x.href}>
              {x.label}
              <span aria-hidden>→</span>
            </Link>
          ))}
        </nav>
        <section className="pro-account-actions" aria-label="Account actions">
          <Link href="/account">Customer view</Link>
          <AccountControls />
        </section>
      </main>
    </div>
  );
}
