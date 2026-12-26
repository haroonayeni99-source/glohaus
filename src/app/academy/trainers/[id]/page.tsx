import { getIdentity } from "@/lib/identity";
import { PublicAcademyMarketplace } from "@/components/academy/public-marketplace";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { AcademyWorkspace } from "@/components/academy/workspace";
import { pageAccount } from "@/lib/page-access";
import { releaseAvailable } from "@/modules/release-control/server";
import { notFound } from "next/navigation";
import { z } from "zod";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy trainer",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (id === "preview-trainer")
    return <AcademyOwnerPage section="Trainer" item={id} />;
  if (
    !z.string().uuid().safeParse(id).success ||
    !(await releaseAvailable("academy"))
  )
    notFound();
  const path = "/academy/trainers/" + id;
  if (!(await getIdentity().catch(() => null)))
    return (
      <>
        <PublicHeader />
        <PublicAcademyMarketplace trainerId={id} />
        <BottomNavigation />
      </>
    );
  const access = await pageAccount(undefined, path);
  if (!access.account)
    return (
      <>
        <PublicHeader />
        <PublicAcademyMarketplace trainerId={id} />
        <BottomNavigation />
      </>
    );
  return <AcademyWorkspace mode="market" trainerId={id} />;
}
