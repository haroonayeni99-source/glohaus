import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withOwner } from "@/modules/admin/repository";
import { AcademyPhotos } from "@/components/academy/photos";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy profile media",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/academy/media");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const records =
    process.env.ACADEMY_ENABLED === "true" &&
    process.env.ACADEMY_APPROVED === "true"
      ? await withOwner(
          async (db) =>
            (
              await db.query<{ data: { id: string; name: string }[] }>(
                "SELECT beauty.owner_academy_profile_media() AS data",
              )
            ).rows[0].data,
        ).catch(() => null)
      : null;
  return (
    <main id="main" className="public-info-page">
      <a href="/admin/academy">Academy management</a>
      <h1>Academy profile media</h1>
      <p>
        Review the requested public use, permission references and redactions.
        Only independently approved images and uploaded portfolio videos become
        public. Review video content, audio rights and embedded private
        information in full.
      </p>
      {records ? (
        records.length ? (
          records.map((t) => (
            <section key={t.id}>
              <h2>{t.name}</h2>
              <AcademyPhotos trainerId={t.id} owner />
            </section>
          ))
        ) : (
          <p>No profile media submissions yet.</p>
        )
      ) : (
        <p>Profile media review is awaiting its verified database release.</p>
      )}
    </main>
  );
}
