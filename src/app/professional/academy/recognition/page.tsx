import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { loadWorkspace } from "@/modules/academy/professional-workspace";
import { RecognitionWorkspace } from "@/components/academy/recognition-workspace";
import type { CourseRecognition } from "@/modules/academy/recognition";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Course recognition evidence",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount(
    "professional",
    "/professional/academy/recognition",
  );
  if (!access.account) return <AccessMessage code={access.error} />;
  const account = access.account;
  const data =
    process.env.ACADEMY_COURSE_RECOGNITION_ENABLED === "true"
      ? await withIdentity(account.authId, async (db) => {
          const workspace = await loadWorkspace(db, account);
          if (!workspace) return null;
          const records = (
            await db.query<{ data: CourseRecognition[] }>(
              "SELECT beauty.academy_recognition_list(false) AS data",
            )
          ).rows[0].data;
          return {
            records,
            courses: workspace.courses
              .filter((c) => c.qualification === "accredited")
              .map((c) => ({ id: c.id, title: c.title })),
          };
        }).catch(() => null)
      : null;
  return (
    <main id="main" className="public-info-page">
      <a href="/professional/academy">Manage Courses</a>
      <h1>Course recognition</h1>
      {data ? (
        <RecognitionWorkspace owner={false} {...data} />
      ) : (
        <p>Course recognition is awaiting its verified database release.</p>
      )}
    </main>
  );
}
