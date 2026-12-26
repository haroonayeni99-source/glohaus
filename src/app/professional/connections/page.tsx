import { releaseSnapshot } from "@/modules/release-control/server";
import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { AccessMessage } from "@/components/access-message";
import { BusinessConnections } from "@/components/business-connections";
import { businessTools } from "@/modules/business-tools/repository";
import { providerReady } from "@/modules/business-tools/oauth";
import { subscriptionReady } from "@/modules/business-tools/subscription";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Connected calendars & social media · GLOHAUS PRO",
};
export default async function Connections({
  searchParams,
}: {
  searchParams: Promise<{ connection?: string }>;
}) {
  const result = await pageAccount("professional");
  if (!result.account)
    return (
      <div className="standalone-message">
        <AccessMessage code={result.error} />
      </div>
    );
  const a = result.account;
  const data = await withIdentity(a.authId, (db) =>
    businessTools(db, a.professionalId!),
  );
  const services = await withIdentity(
    a.authId,
    async (db) =>
      (
        await db.query<{ id: string; name: string }>(
          "SELECT id,name FROM beauty.services WHERE professional_id=$1 AND active ORDER BY name",
          [a.professionalId],
        )
      ).rows,
  );
  const access=await releaseSnapshot(["google-calendar","microsoft-calendar","universal-calendar","apple-calendar","instagram","tiktok"]);
  const ready = {
    google: access["google-calendar"].available && providerReady("google", a.professionalId!),
    outlook: access["microsoft-calendar"].available && providerReady("outlook", a.professionalId!),
    ics: access["universal-calendar"].available && providerReady("ics"),
    instagram: access["instagram"].available && providerReady("instagram", a.professionalId!),
    tiktok: access["tiktok"].available && providerReady("tiktok", a.professionalId!),
  };
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="more"
        displayName={a.displayName}
        professionalId={a.professionalId}
      />
      <main id="main" className="pro-main pro-management-page">
        <Link className="pro-back-link" href="/professional/more">
          ← More
        </Link>

        <h1>Connected accounts</h1>
        <p className="pro-page-lead">Manage your calendars and social accounts.</p>
        <BusinessConnections
          {...JSON.parse(JSON.stringify(data))}
          services={services}
          ready={ready}
          canIssueSubscription={access["apple-calendar"].available && access["universal-calendar"].available}
          subscriptionEnabled={subscriptionReady(a.professionalId!)}
          callback={(await searchParams).connection}
        />
      </main>
    </div>
  );
}
