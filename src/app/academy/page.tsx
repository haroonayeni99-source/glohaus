import { getIdentity } from "@/lib/identity";
import { PublicAcademyMarketplace } from "@/components/academy/public-marketplace";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { pageAccount } from "@/lib/page-access";
import { AcademyWorkspace } from "@/components/academy/workspace";
import { releaseAvailable } from "@/modules/release-control/server";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy",
  robots: { index: false, follow: false },
};

export default async function AcademyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (
    process.env.ACADEMY_ENABLED !== "true" ||
    process.env.ACADEMY_APPROVED !== "true" ||
    !(await releaseAvailable("academy"))
  )
    return <AcademyOwnerPage section="Courses" />;
  const { course, ref, checkout } = await searchParams;
  const query = new URLSearchParams();
  if (typeof course === "string" && course.length <= 64)
    query.set("course", course);
  if (typeof ref === "string" && ref.length <= 128) query.set("ref", ref);
  if (!(await getIdentity().catch(() => null)))
    return (
      <>
        <PublicHeader />
        <PublicAcademyMarketplace courseId={query.get("course") ?? undefined} />
        <BottomNavigation />
      </>
    );
  const access = await pageAccount(
    undefined,
    query.size ? "/academy?" + query : "/academy",
  );
  if (!access.account)
    return (
      <>
        <PublicHeader />
        <PublicAcademyMarketplace courseId={query.get("course") ?? undefined} />
        <BottomNavigation />
      </>
    );
  return (
    <AcademyWorkspace
      mode="market"
      courseId={query.get("course")}
      referral={query.get("ref")}
      checkout={
        checkout === "returned" || checkout === "cancelled"
          ? checkout
          : undefined
      }
    />
  );
}
