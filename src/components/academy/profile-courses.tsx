import { withIdentity } from "@/lib/db";
import { releaseAvailable } from "@/modules/release-control/server";
import Link from "@/components/branded-link";
import type { Course } from "./shared";
export async function ProfileAcademyCourses({
  professionalId,
}: {
  professionalId: string;
}) {
  if (!(await releaseAvailable("academy"))) return null;
  const partners = await releaseAvailable("academy-partnerships");
  const courses = await withIdentity(
    "",
    async (db) =>
      (
        await db.query<{ courses: Course[] }>(
          "SELECT beauty.professional_academy_courses($1,$2) AS courses",
          [professionalId, partners],
        )
      ).rows[0].courses,
  ).catch(() => []);
  if (!courses.length) return null;
  return (
    <section className="professional-section" aria-label="Academy courses">
      <h2>Academy courses</h2>
      {courses.map((course) => (
        <p key={course.id}>
          <Link href={`/academy/courses/${course.id}`}>{course.title}</Link> ·{" "}
          {new Intl.NumberFormat("en-GB", {
            style: "currency",
            currency: "GBP",
          }).format(course.price_pence / 100)}
        </p>
      ))}
    </section>
  );
}
