import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Become a Trainer",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("professional", "/professional/academy");
  if (!access.account) return <AccessMessage code={access.error} />;
  return (
    <main id="main" className="public-info-page">
      <Link href="/professional">Professional Hub</Link>
      <h1>Become a Trainer</h1>
      <p>
        Apply to teach independently or as a training organisation. Taking part
        in Academy is optional.
      </p>
      <p>
        Tell us your training business name, subjects, experience, instructor
        details and the qualifications or certificates your courses offer.
        Applications and qualification claims require review before courses can
        be published.
      </p>
      <Link
        className="button"
        href="/contact?topic=Professional%20account&reference=Academy%20trainer%20or%20organisation%20application"
      >
        Apply to become a trainer or Academy partner
      </Link>
      <p>
        Course management is being prepared. Applying does not publish a course
        or enable payments.
      </p>
      <h2>Course photo permissions</h2>
      <p>
        Photos of classes, demonstrations and certificate presentations need
        permission from every identifiable person. Hide names, certificate
        numbers, signatures, QR codes and other personal certificate details
        before submitting a photo. If anyone withdraws permission, remove the
        photo and tell GLOHAUS immediately.
      </p>
      <Link href="/contact?topic=Privacy%20complaint&reference=Academy%20photo%20permission%20withdrawal">
        Request removal of an Academy photo
      </Link>
      <Link href="/academy">Browse Find Courses</Link>
    </main>
  );
}
