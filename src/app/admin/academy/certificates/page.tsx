import { pageAccount } from "@/lib/page-access";
import { adminDelegationReady } from "@/modules/admin-permissions/management";
import { withOwner, withAdminCapability } from "@/modules/admin/repository";
import { AccessMessage } from "@/components/access-message";
import { RevokeCertificate } from "@/components/academy/certificate-actions";
import type { LearningCertificate } from "@/modules/academy/certificates";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Learning certificates",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await pageAccount("admin", "/admin/academy/certificates");
  if (
    !access.account ||
    (!access.account.roles.includes("owner") && !adminDelegationReady())
  )
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const review = <T,>(
    work: (db: import("@/modules/accounts/repository").SqlClient) => Promise<T>,
  ) =>
    adminDelegationReady()
      ? withAdminCapability("certificates.review", undefined, false, work)
      : withOwner(work);
  const records =
    process.env.ACADEMY_CERTIFICATES_ENABLED === "true"
      ? await review(
          async (db) =>
            (
              await db.query<{ data: LearningCertificate[] }>(
                adminDelegationReady()
                  ? "SELECT beauty.admin_learning_certificates() AS data"
                  : "SELECT beauty.owner_academy_certificates() AS data",
              )
            ).rows[0].data,
        ).catch(() => null)
      : null;
  return (
    <main id="main" className="public-info-page">
      <a
        href={
          access.account.roles.includes("owner")
            ? "/admin/academy"
            : "/admin/workspace"
        }
      >
        {access.account.roles.includes("owner")
          ? "Academy management"
          : "Admin workbench"}
      </a>
      <h1>Learning certificates</h1>
      {records ? (
        records.length ? (
          records.map((c) => (
            <article key={c.id}>
              <h2>{c.course_title}</h2>
              <p>
                {c.learner_name} · {c.certificate_type} · {c.id}
              </p>
              {c.revoked_at ? (
                <p>Revoked: {c.revocation_reason}</p>
              ) : (
                <RevokeCertificate
                  id={c.id}
                  delegated={!access.account.roles.includes("owner")}
                />
              )}
            </article>
          ))
        ) : (
          <p>No certificates issued.</p>
        )
      ) : (
        <p>Certificate management is awaiting its verified database release.</p>
      )}
    </main>
  );
}
