import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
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
  const access = await pageAccount(
    undefined,
    query.size ? "/academy?" + query : "/academy",
  );
  if (!access.account) return <AccessMessage code={access.error} />;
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
