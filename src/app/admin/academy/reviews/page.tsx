import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withOwner } from "@/modules/admin/repository";
import { AcademyReviewModeration } from "@/components/academy/review-moderation";
import type { LearnerReview } from "@/modules/academy/reviews";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy review moderation",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/academy/reviews");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const records =
    process.env.ACADEMY_LEARNER_REVIEWS_ENABLED === "true"
      ? await withOwner(
          async (db) =>
            (
              await db.query<{ data: (LearnerReview & { title: string })[] }>(
                "SELECT beauty.owner_academy_reviews() AS data",
              )
            ).rows[0].data,
        ).catch(() => null)
      : null;
  return (
    <main id="main" className="public-info-page">
      <a href="/admin/academy">Academy management</a>
      <h1>Learner reviews</h1>
      {records ? (
        <AcademyReviewModeration records={records} />
      ) : (
        <p>Review moderation is awaiting its verified database release.</p>
      )}
    </main>
  );
}
