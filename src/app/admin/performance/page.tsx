import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withOwner } from "@/modules/admin/repository";
import { ownerActivity } from "@/modules/owner-activity/repository";
import { ownerPerformance } from "@/modules/owner-performance/repository";
import { OwnerPerformance } from "@/components/owner-performance";
import { OwnerActivity } from "@/components/owner-activity";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Admin Performance",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/performance");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const report = await withOwner((db) => ownerPerformance(db, {})).catch(
    () => null,
  );
  const data = report
    ? null
    : await withOwner((db) => ownerActivity(db, { q: "" })).catch(() => null);
  return (
    <main id="main" className="public-info-page">
      <a href="/admin">Owner dashboard</a>
      <h1>Admin Performance</h1>
      {report ? (
        <OwnerPerformance initial={report} />
      ) : data ? (
        <OwnerActivity initial={data} performance />
      ) : (
        <p role="status">Recorded activity is temporarily unavailable.</p>
      )}
    </main>
  );
}
