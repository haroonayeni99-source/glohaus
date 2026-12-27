import { withOwner } from "@/modules/admin/repository";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { supportInbox } from "@/modules/support/repository";
import { OwnerApplications } from "@/components/owner-applications";
import type { Decision } from "@/modules/applications/domain";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Applications",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/applications");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const data = await withOwner(async (db) => {
    const ready = (
      await db.query<{ ready: boolean }>(
        "SELECT to_regprocedure('beauty.owner_application_decisions()') IS NOT NULL AS ready",
      )
    ).rows[0].ready;
    const listReady = (
      await db.query<{ ready: boolean }>(
        "SELECT to_regprocedure('beauty.owner_application_requests()') IS NOT NULL AS ready",
      )
    ).rows[0].ready;
    const requests = listReady
      ? (
          await db.query<{
            data: import("@/modules/support/domain").SupportRequest[];
          }>("SELECT beauty.owner_application_requests() AS data")
        ).rows[0].data
      : await supportInbox(db);
    const history = ready
      ? (
          await db.query<{ data: Decision[] }>(
            "SELECT beauty.owner_application_decisions() AS data",
          )
        ).rows[0].data
      : [];
    return { requests, history, ready };
  }).catch(() => null);
  return (
    <main id="main" className="public-info-page">
      <a href="/admin">Owner dashboard</a>
      <h1>Applications</h1>
      {data ? (
        <OwnerApplications {...data} />
      ) : (
        <p role="status">
          Applications are temporarily unavailable. Please reload.
        </p>
      )}
    </main>
  );
}
