import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { AcademyWorkspace } from "@/components/academy/workspace";
import { AccessMessage } from "@/components/access-message";
import { pageAccount } from "@/lib/page-access";
import { releaseAvailable } from "@/modules/release-control/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Become a Trainer", robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await releaseAvailable("academy"))) return <AcademyOwnerPage section="Trainer registration" />;
  const access = await pageAccount(undefined, "/academy/train");
  if (!access.account) return <AccessMessage code={access.error} returnTo="/academy/train" />;
  return <AcademyWorkspace mode="market" initialTab="Teach" />;
}
