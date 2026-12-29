import { AcademyOwnerPage } from "@/components/academy/owner-page";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { AcademyWorkspace } from "@/components/academy/workspace";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy management",
  robots: { index: false, follow: false },
};

export default async function AcademyManagementPage() {
  const access = await pageAccount("admin", "/admin/academy");
  if (!access.account) return <AccessMessage code={access.error} />;
  if (!access.account.roles.includes("owner")) notFound();
  if (!(
    process.env.ACADEMY_ENABLED === "true" &&
    process.env.ACADEMY_APPROVED === "true"
  ))
    return <AcademyOwnerPage section="Academy management" />;
  return (
    <>
      <nav aria-label="Academy review tools">
        <a href="/admin/academy/media">Profile media review</a>{" "}
        <a href="/admin/academy/reviews">Learner reviews</a>{" "}
        <a href="/admin/academy/recognition">Course recognition</a>{" "}
        <a href="/admin/academy/certificates">Certificates</a>
      </nav>
      <AcademyWorkspace
        resolutionEnabled={process.env.RESOLUTION_CENTRE_ENABLED === "true"}
        mode="owner"
        enabled={
          process.env.ACADEMY_ENABLED === "true" &&
          process.env.ACADEMY_APPROVED === "true"
        }
      />
    </>
  );
}
