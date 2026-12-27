import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withOwner } from "@/modules/admin/repository";
import { ownerActivity } from "@/modules/owner-activity/repository";
import { OwnerActivity } from "@/components/owner-activity";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Activity & Audit History",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/activity");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const data = await withOwner((db) => ownerActivity(db, { q: "" })).catch(
    () => null,
  );
  return (
    <main id="main" className="public-info-page">
      <a href="/admin">Owner dashboard</a>
      <h1>Activity &amp; Audit History</h1>
      {data ? (
        <OwnerActivity initial={data} />
      ) : (
        <p role="status">Audit records are temporarily unavailable.</p>
      )}
    </main>
  );
}
