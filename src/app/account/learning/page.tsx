import { IssueCertificate } from "@/components/academy/certificate-actions";
import { LearnerReviewForm } from "@/components/academy/learner-review";
import type { LearnerReview } from "@/modules/academy/reviews";
import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "My Learning",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount(undefined, "/account/learning");
  if (!access.account) return <AccessMessage code={access.error} />;
  const account = access.account;
  const records = await withIdentity(account.authId, async (db) => {
    const ready = (
      await db.query<{ ready: boolean }>(
        "SELECT to_regprocedure('beauty.academy_overview(boolean,boolean,boolean)') IS NOT NULL AS ready",
      )
    ).rows[0].ready;
    if (!ready) return [];
    const data = (
      await db.query<{
        data: {
          courses: { id: string; title: string; starts_at: string }[];
          bookings: {
            id: string;
            course_id: string;
            learner_id: string;
            status: string;
            attendance: string | null;
          }[];
        };
      }>("SELECT beauty.academy_overview(false,true,false) AS data")
    ).rows[0].data;
    const reviewsReady =
      process.env.ACADEMY_LEARNER_REVIEWS_ENABLED === "true" &&
      (
        await db.query<{ ready: boolean }>(
          "SELECT to_regprocedure('beauty.my_academy_reviews()') IS NOT NULL AS ready",
        )
      ).rows[0].ready;
    const reviews = reviewsReady
      ? (
          await db.query<{ data: LearnerReview[] }>(
            "SELECT beauty.my_academy_reviews() AS data",
          )
        ).rows[0].data
      : [];
    return data.bookings
      .filter((b) => b.learner_id === account.id)
      .map((b) => ({
        id: b.id,
        status: b.status,
        canReview:
          reviewsReady &&
          b.status === "completed" &&
          b.attendance === "attended",
        review: reviews.find((r) => r.booking_id === b.id),
        course: data.courses.find((c) => c.id === b.course_id),
      }));
  }).catch(() => null);
  return (
    <>
      <PublicHeader signedIn />
      <main id="main" className="public-info-page">
        <Link href="/account">Your account</Link>
        <h1>My Learning</h1>
        {records === null ? (
          <p role="status">
            Your learning records are temporarily unavailable. Please try again
            shortly.
          </p>
        ) : records.length ? (
          records.map((record) => (
            <article key={record.id}>
              <h2>{record.course?.title ?? "Course booking"}</h2>
              <p>{record.status}</p>
              {process.env.ACADEMY_CERTIFICATES_ENABLED === "true" &&
                record.status === "completed" && (
                  <IssueCertificate bookingId={record.id} />
                )}
              {record.canReview && (
                <LearnerReviewForm
                  bookingId={record.id}
                  review={record.review}
                />
              )}
              {record.course && (
                <time dateTime={record.course.starts_at}>
                  {new Date(record.course.starts_at).toLocaleString("en-GB", {
                    timeZone: "Europe/London",
                  })}
                </time>
              )}
            </article>
          ))
        ) : (
          <p>Your booked courses will appear here.</p>
        )}
        <Link href="/academy">Find Courses</Link>
      </main>
      <BottomNavigation signedIn />
    </>
  );
}
