import { ownerAnalyticsPreview } from "@/modules/professional-business/owner-preview";
import { Suspense } from "react";
import { withIdentity } from "@/lib/db";
import { WorkspaceSwitcher } from "@/components/professional-analytics/workspace-switcher";
import { pageAccount } from "@/lib/page-access";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { NavigationContent } from "@/components/persistent-navigation";
import { AccessMessage } from "@/components/access-message";
async function PublishedWorkspaceSwitcher({
  authId,
  professionalId,
}: {
  authId: string;
  professionalId: string;
}) {
  let profileHref: string | null = null;
  try {
    const result = await withIdentity(authId, (db) =>
      db.query<{ slug: string }>(
        "SELECT slug FROM beauty.public_professionals WHERE id=$1",
        [professionalId],
      ),
    );
    const slug = result.rows[0]?.slug;
    if (slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      profileHref = `/p/${encodeURIComponent(slug)}`;
  } catch {
    /* Profile lookup must never block the business workspace. */
  }
  return <WorkspaceSwitcher profileHref={profileHref} />;
}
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
        ownerAnalyticsPreview={ownerAnalyticsPreview(result.account)}
        workspaceSwitcher={
          <Suspense fallback={<WorkspaceSwitcher profilePending />}>
            <PublishedWorkspaceSwitcher
              authId={result.account.authId}
              professionalId={result.account.professionalId!}
            />
          </Suspense>
        }
      />
      <NavigationContent>{children}</NavigationContent>
    </div>
  );
}
