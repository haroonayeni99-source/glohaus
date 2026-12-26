import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { AccountControls } from "@/components/account-controls";
import { professionalSections } from "@/modules/professional-business/navigation";
import { ownerAnalyticsPreview } from "@/modules/professional-business/owner-preview";
import { businessSuiteReady } from "@/modules/professional-business/domain";
export const dynamic = "force-dynamic";
export const metadata = { title: "More · GLOHAUS PRO" };
export default async function Page() {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  const a = access.account;
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="more"
        displayName={a.displayName}
        professionalId={a.professionalId}
      />
      <main id="main" className="pro-main pro-management-page">
        <h1>More</h1>
        <section
          className="pro-account-actions"
          aria-label="Navigation shortcuts"
        >
          <Link href="/">Home</Link>
          <Link href="/professional/academy">Academy training</Link>
          <Link href="/academy">Find Courses</Link>
        </section>
        <div className="pro-more-grid">
          {professionalSections(
            businessSuiteReady(a.professionalId!),
            ownerAnalyticsPreview(a),
          ).map((s) => (
            <section key={s.label}>
              <Link className="pro-more-heading" href={s.href}>
                <h2>{s.label}</h2>
                <span aria-hidden>→</span>
              </Link>
              {s.children.length > 0 && (
                <details>
                  <summary>{s.label} tools</summary>
                  <nav aria-label={`${s.label} options`}>
                    {s.children.map((c) => (
                      <Link href={c.href} key={c.href}>
                        {c.label}
                      </Link>
                    ))}
                  </nav>
                </details>
              )}
            </section>
          ))}
        </div>
        <section className="pro-account-actions" aria-label="Account actions">
          <Link href="/account">Customer view</Link>
          <Link href="/notifications?view=professional">Notifications</Link>
          <AccountControls />
        </section>
      </main>
    </div>
  );
}
