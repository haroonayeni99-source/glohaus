import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import {
  TrainerApplication,
  TrainerReply,
} from "@/components/academy/trainer-application";
import { intakeFor } from "@/modules/academy/professional-status";
import { applicationStates } from "@/modules/academy/trainer-intake";
import { academyBrowsingAccess } from "@/modules/academy/public-catalogue";
import styles from "@/components/academy/academy.module.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy training",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const result = await pageAccount("professional", "/professional/academy");
  if (!result.account) return <AccessMessage code={result.error} />;
  const account = result.account;
  const [record, access] = await Promise.all([
    intakeFor(account),
    academyBrowsingAccess(),
  ]);
  const reference =
    record && record !== "unavailable" ? record.id : "Academy application";
  return (
    <main id="main" className={`pro-main pro-management-page ${styles.shell}`}>
      <header>
        <Link href="/professional">Professional Hub</Link>
        <h1>{record ? "Application status" : "Become a Trainer"}</h1>
        {!record && (
          <p>
            Teach on your own or with a training organisation. Joining Academy
            is optional.
          </p>
        )}
      </header>
      {record === "unavailable" ? (
        <section>
          <h2>We couldn’t retrieve your status</h2>
          <p>
            Refresh the page or ask support to check your reference. Don’t
            submit a second application.
          </p>
        </section>
      ) : record ? (
        <section aria-label="Your application">
          <h2 role="status">{applicationStates[record.status]}</h2>
          <p>Reference: {record.id}</p>
          {record.reply && (
            <>
              <h3>Latest reply</h3>
              <p style={{ whiteSpace: "pre-wrap" }}>{record.reply}</p>
            </>
          )}
          <p>
            {record.status === "awaiting_customer"
              ? "Reply below with the information the team requested."
              : record.status === "resolved"
                ? "Review the team’s reply for the outcome. Closing a request does not grant publishing access."
                : "We’ll email your account address about the review. You don’t need to reapply."}
          </p>
          {record.status !== "resolved" && <TrainerReply />}
        </section>
      ) : !account.professionalId ? (
        <p>
          <Link href="/professional/profile">
            Complete your professional profile
          </Link>{" "}
          before applying.
        </p>
      ) : !access.available ? (
        <p role="status">
          New Academy applications aren’t available right now.
        </p>
      ) : (
        <section aria-label="Trainer or organisation">
          <h2>About your training</h2>
          <p>
            Applications and qualification claims need independent review.
            Applying does not publish courses, accept financial terms or switch
            on payments.
          </p>
          <TrainerApplication />
        </section>
      )}
      <nav aria-label="Application help" className={styles.row}>
        <Link
          href={
            "/contact?" +
            new URLSearchParams({ topic: "Professional account", reference })
          }
        >
          {record
            ? "Contact the review team"
            : "Already applied? Check with the team"}
        </Link>
        <Link href="/academy">Find Courses</Link>
      </nav>
      <details>
        <summary>Course photo permissions</summary>
        <p>
          Get permission from everyone identifiable in class, demonstration and
          certificate photos. Hide names, numbers, signatures and QR codes on
          certificates. Remove the photo and notify GLOHAUS if permission is
          withdrawn.
        </p>
        <Link href="/contact?topic=Privacy%20complaint&reference=Academy%20photo%20permission%20withdrawal">
          Request removal of an Academy photo
        </Link>
      </details>
    </main>
  );
}
