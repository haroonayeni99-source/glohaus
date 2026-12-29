import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { withOwner, withAdminCapability } from "@/modules/admin/repository";
import { RecognitionWorkspace } from "@/components/academy/recognition-workspace";
import type { CourseRecognition } from "@/modules/academy/recognition";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Course recognition",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/academy/recognition");
  if (
    !access.account ||
    (!access.account.roles.includes("owner") && !adminDelegationReady())
  )
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const review = <T,>(
    work: (db: import("@/modules/accounts/repository").SqlClient) => Promise<T>,
  ) =>
    adminDelegationReady()
      ? withAdminCapability("certificates.review", undefined, false, work)
      : withOwner(work);
  const records =
    process.env.ACADEMY_COURSE_RECOGNITION_ENABLED === "true"
      ? await review(
          async (db) =>
            (
              await db.query<{ data: CourseRecognition[] }>(
                adminDelegationReady()
                  ? "SELECT beauty.admin_course_recognitions() AS data"
                  : "SELECT beauty.academy_recognition_list(true) AS data",
              )
            ).rows[0].data,
        ).catch(() => null)
      : null;
  return (
    <main id="main" className="public-info-page">
      <a
        href={
          access.account.roles.includes("owner")
            ? "/admin/academy"
            : "/admin/workspace"
        }
      >
        {access.account.roles.includes("owner")
          ? "Academy management"
          : "Admin workbench"}
      </a>
      <h1>Course recognition</h1>
      {records ? (
        <RecognitionWorkspace
          owner
          records={records}
          delegated={!access.account.roles.includes("owner")}
        />
      ) : (
        <p>Course recognition is awaiting its verified database release.</p>
      )}
    </main>
  );
}
