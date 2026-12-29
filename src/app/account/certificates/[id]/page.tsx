import { z } from "zod";
import { notFound } from "next/navigation";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { AccessMessage } from "@/components/access-message";
import { PrintCertificate } from "@/components/academy/certificate-actions";
import type { LearningCertificate } from "@/modules/academy/certificates";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Learning certificate",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (
    !z.uuid().safeParse(id).success ||
    process.env.ACADEMY_CERTIFICATES_ENABLED !== "true"
  )
    notFound();
  const access = await pageAccount(undefined, "/account/certificates/" + id);
  if (!access.account) return <AccessMessage code={access.error} />;
  const record = await withIdentity(
    access.account.authId,
    async (db) =>
      (
        await db.query<{ data: LearningCertificate }>(
          "SELECT beauty.academy_certificate($1) AS data",
          [id],
        )
      ).rows[0].data,
  ).catch(() => null);
  if (!record) notFound();
  return (
    <main id="main" className="public-info-page">
      <a href="/account/learning">My Learning</a>
      <h1>
        {record.certificate_type === "attendance"
          ? "Attendance certificate"
          : "Completion certificate"}
      </h1>
      {record.revoked_at ? (
        <p role="status">
          This certificate was revoked. {record.revocation_reason}
        </p>
      ) : (
        <>
          <p>This records that</p>
          <h2>{record.learner_name}</h2>
          <p>
            {record.certificate_type === "attendance"
              ? "attended"
              : "completed"}{" "}
            {record.course_title}
          </p>
          <p>Training provider: {record.trainer_name}</p>
          <p>
            Course completed:{" "}
            {new Date(record.course_ended_at).toLocaleDateString("en-GB", {
              timeZone: "Europe/London",
            })}
          </p>
          <p>
            Issued:{" "}
            {new Date(record.issued_at).toLocaleDateString("en-GB", {
              timeZone: "Europe/London",
            })}
          </p>
          <p>Reference: {record.id}</p>
          <p>
            GLOHAUS platform learning record. This is not an externally
            accredited qualification or evidence of professional licensing.
          </p>
          <PrintCertificate />
        </>
      )}
    </main>
  );
}
