import { withIdentity } from "@/lib/db";
import {
  academyBrowsingAccess,
  publicAcademyCatalogue,
} from "@/modules/academy/public-catalogue";
import Link from "@/components/branded-link";
export async function ProfileAcademyCourses({
  professionalId,
}: {
  professionalId: string;
}) {
  if (!(await academyBrowsingAccess()).available) return null;
  const ids = await withIdentity<string[]>("", async (db) => {
    const ready = (
      await db.query<{ ready: boolean }>(
        "SELECT to_regprocedure('beauty.professional_academy_courses(uuid,boolean)') IS NOT NULL AS ready",
      )
    ).rows[0]?.ready;
    if (!ready) return [];
    const data =
      (
        await db.query<{ courses: { id: string }[] }>(
          "SELECT beauty.professional_academy_courses($1,true) AS courses",
          [professionalId],
        )
      ).rows[0]?.courses ?? [];
    return data.map((c) => c.id);
  }).catch((): string[] => []);
  if (!ids.length) return null;
  const data = await publicAcademyCatalogue().catch(() => null);
  const courses = data?.courses.filter((c) => ids.includes(c.id)) ?? [];
  if (!courses.length) return null;
  return (
    <section className="professional-section" aria-label="Academy courses">
      <h2>Academy courses</h2>
      {courses.map((c) => (
        <p key={c.id}>
          <Link href={`/academy/courses/${c.id}`}>{c.title}</Link> ·{" "}
          {new Intl.NumberFormat("en-GB", {
            style: "currency",
            currency: "GBP",
          }).format(c.price_pence / 100)}
        </p>
      ))}
    </section>
  );
}
