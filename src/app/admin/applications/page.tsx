import { discoverApplications } from "@/modules/application-discovery/read";
import { withOwner } from "@/modules/admin/repository";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { supportInbox } from "@/modules/support/repository";
import { OwnerApplications } from "@/components/owner-applications";
import type { Decision } from "@/modules/applications/domain";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Applications",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const access = await pageAccount("admin", "/admin/applications");
  if (!access.account?.roles.includes("owner"))
    return <AccessMessage code={access.error ?? "FORBIDDEN"} />;
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const data = await withOwner(async (db) => {
    const ready = (
      await db.query<{ ready: boolean }>(
        "SELECT to_regprocedure('beauty.owner_application_decisions()') IS NOT NULL AS ready",
      )
    ).rows[0].ready;
    const listReady = (
      await db.query<{ ready: boolean }>(
        "SELECT to_regprocedure('beauty.owner_application_requests()') IS NOT NULL AS ready",
      )
    ).rows[0].ready;
    const requests = listReady
      ? (
          await db.query<{
            data: import("@/modules/support/domain").SupportRequest[];
          }>("SELECT beauty.owner_application_requests() AS data")
        ).rows[0].data
      : await supportInbox(db);
    const history = ready
      ? (
          await db.query<{ data: Decision[] }>(
            "SELECT beauty.owner_application_decisions() AS data",
          )
        ).rows[0].data
      : [];
    const discovery = await discoverApplications(db, q, {
      requests,
      limited: !listReady,
    });
    return { requests, history, ready, discovery };
  }).catch(() => null);
  return (
    <main id="main" className="public-info-page">
      <a href="/admin">Owner dashboard</a>
      <h1>Applications</h1>
      <form method="get">
        <label>
          Find an application or retrieve an older case by its full reference
          <input name="q" type="search" maxLength={200} defaultValue={q} />
        </label>
        <button>Find application</button>
      </form>
      {data?.discovery.limited && (
        <p>
          The fallback list covers the latest 100 support records. A full
          reference retrieves its exact case even outside that window.
        </p>
      )}
      {q &&
        data &&
        !data.discovery.matches.length &&
        !data.discovery.direct && (
          <p>
            No matching application found. Try its full reference to retrieve an
            older case.
          </p>
        )}
      {data?.discovery.direct && (
        <article aria-label="Exact application case">
          <h2>Case {data.discovery.direct.id}</h2>
          <p>
            {data.discovery.direct.topic} · Case status:{" "}
            {data.discovery.direct.status}
          </p>
          <p>
            Case status and previous comments are not approval. Approval is
            recorded only through an explicit application decision below.
          </p>
          <p style={{ whiteSpace: "pre-wrap" }}>
            {data.discovery.direct.message}
          </p>
          <h3>Supporting documents</h3>
          {!data.discovery.direct.evidence.length && (
            <p>No documents attached.</p>
          )}
          {data.discovery.direct.evidence.map((f) => (
            <p key={f.id}>
              <a
                href={`/api/v1/support/${data.discovery.direct!.id}/evidence/${f.id}`}
                target="_blank"
                rel="noreferrer"
              >
                {f.caption || "Supporting evidence"}
              </a>
            </p>
          ))}
          <h3>Case history</h3>
          {data.discovery.direct.events.map((e) => (
            <p key={e.id}>
              {new Date(e.created_at).toLocaleString("en-GB", {
                timeZone: "Europe/London",
              })}{" "}
              · {e.fromStaff ? "Staff" : "Applicant"} ·{" "}
              {e.public ? "Applicant-visible" : "Private"}: {e.body}
            </p>
          ))}
        </article>
      )}

      {data ? (
        <OwnerApplications
          requests={q ? data.discovery.matches : data.requests}
          history={data.history}
          ready={data.ready}
        />
      ) : (
        <p role="alert">
          Applications are temporarily unavailable.{" "}
          <a
            href={
              q
                ? "/admin/applications?q=" + encodeURIComponent(q)
                : "/admin/applications"
            }
          >
            Try again
          </a>
        </p>
      )}
    </main>
  );
}
