import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withOwner } from "@/modules/admin/repository";
import { RecognitionWorkspace } from "@/components/academy/recognition-workspace";
import type { CourseRecognition } from "@/modules/academy/recognition";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Course recognition",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/academy/recognition");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const records =
    process.env.ACADEMY_COURSE_RECOGNITION_ENABLED === "true"
      ? await withOwner(
          async (db) =>
            (
              await db.query<{ data: CourseRecognition[] }>(
                "SELECT beauty.academy_recognition_list(true) AS data",
              )
            ).rows[0].data,
        ).catch(() => null)
      : null;
  return (
    <main id="main" className="public-info-page">
      <a href="/admin/academy">Academy management</a>
      <h1>Course recognition</h1>
      {records ? (
        <RecognitionWorkspace owner records={records} />
      ) : (
        <p>Course recognition is awaiting its verified database release.</p>
      )}
    </main>
  );
}
