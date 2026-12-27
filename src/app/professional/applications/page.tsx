import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { PlatformApplications } from "@/components/platform-applications";
import {
  myApplications,
  platformApplicationsReady,
} from "@/modules/applications/intake";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Professional applications",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount(
    "professional",
    "/professional/applications",
  );
  if (!access.account) return <AccessMessage code={access.error} />;
  const account = access.account;
  const data = platformApplicationsReady()
    ? await withIdentity(account.authId, myApplications).catch(() => null)
    : null;
  return (
    <main id="main" className="public-info-page">
      <a href="/professional">Professional Hub</a>
      <h1>Applications and verification</h1>
      {data ? (
        <PlatformApplications cases={data} />
      ) : (
        <p>
          The simplified application workflow is awaiting its verified database
          release.
        </p>
      )}
    </main>
  );
}
