import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withAdminCapability } from "@/modules/admin/repository";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import {
  AdminCourseReview,
  type AdminReviewCourse,
} from "@/components/admin-course-review";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Course review",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/courses");
  if (!access.account) return <AccessMessage code={access.error} />;
  const courses = adminDelegationReady()
    ? await withAdminCapability(
        "courses.manage",
        undefined,
        false,
        async (db) =>
          (
            await db.query<{ data: AdminReviewCourse[] }>(
              "SELECT beauty.admin_course_overview() AS data",
            )
          ).rows[0].data,
      ).catch(() => null)
    : null;
  return (
    <main id="main" className="public-info-page">
      <a href="/admin/workspace">Admin workbench</a>
      <h1>Course review</h1>
      {courses ? (
        <AdminCourseReview courses={courses} />
      ) : (
        <p>Course review requires assigned access and verified activation.</p>
      )}
    </main>
  );
}
