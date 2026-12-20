import { controlsEnabled } from "@/modules/release-control/server";
import { OwnerReleaseControls } from "@/components/owner-release-controls";
import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { AuthFrame } from "@/components/auth-frame";
import { AccessMessage } from "@/components/access-message";
import { releaseCatalogue } from "@/modules/release-control/catalogue";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Feature & Release Control | GLOHAUS",
  robots: { index: false, follow: false },
};
export default async function ReleasesPage() {
  const access = await pageAccount("admin", "/admin/releases");
  if (!access.account)
    return (
      <AuthFrame>
        <AccessMessage code={access.error ?? undefined} />
      </AuthFrame>
    );
  if (!access.account.roles.includes("owner"))
    return (
      <main>
        <h1>Owner access required</h1>
      </main>
    );
  return (
    <main id="main" style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
      <Link href="/admin">← Owner Control Centre</Link> ·{" "}
      <Link href="/admin/academy">Academy management</Link>
      <h1>Feature &amp; Release Control</h1>
      <p>
        Readiness recommendations. These do not change live access or replace
        mandatory approvals.
      </p>
      <p role="status">
        {controlsEnabled()
          ? "Access controls enabled. Existing verification and payment safeguards still apply."
          : "Viewing only. Saving is disabled pending database and enforcement checks."}
      </p>
      <OwnerReleaseControls enabled={controlsEnabled()} />
      {releaseCatalogue.map((f) => (
        <section key={f.id} style={{ marginBlock: 24 }}>
          <h2>{f.name}</h2>
          <p>
            <strong>Recommended: {f.recommended.replaceAll("_", " ")}</strong>
          </p>
          <p>{f.readiness}</p>
          <details>
            <summary>Enforcement checklist</summary>
            <ul>
              {f.boundaries.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </details>
        </section>
      ))}
    </main>
  );
}
