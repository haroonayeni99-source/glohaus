import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { TrainerReviews } from "@/components/academy/review-followup";
import type { TrainerReview } from "@/modules/academy/reviews";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Learner feedback",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount(
    "professional",
    "/professional/academy/reviews",
  );
  if (!access.account) return <AccessMessage code={access.error} />;
  const reviews =
    process.env.ACADEMY_LEARNER_REVIEWS_ENABLED !== "true"
      ? null
      : await withIdentity(access.account.authId, async (db) => {
          const ready = (
            await db.query<{ ready: boolean }>(
              "SELECT to_regprocedure('beauty.trainer_academy_reviews()') IS NOT NULL AS ready",
            )
          ).rows[0]?.ready;
          if (!ready) return null;
          return (
            await db.query<{ data: TrainerReview[] }>(
              "SELECT beauty.trainer_academy_reviews() AS data",
            )
          ).rows[0].data;
        }).catch(() => null);
  return (
    <main id="main" className="pro-main pro-management-page">
      <Link href="/professional/academy">Manage Courses</Link>
      <h1>Learner feedback</h1>
      <p>
        Responses are public when the review is visible. Never include private
        learner or booking information.
      </p>
      {reviews ? (
        <TrainerReviews reviews={reviews} />
      ) : (
        <p>Learner feedback management is currently unavailable.</p>
      )}
    </main>
  );
}
