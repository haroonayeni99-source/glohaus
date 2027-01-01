import { ApplicationEvidence } from "@/components/application-evidence";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { withOwner } from "@/modules/admin/repository";
import { discoverApplications } from "@/modules/application-discovery/read";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Find applications",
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
  const params = await searchParams,
    q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const data = await withOwner((db) => discoverApplications(db, q)).catch(
    () => null,
  );
  const selected = data?.matches.find((r) => r.id === data.direct?.id);
  return (
    <main id="main" className="public-info-page">
      <a href="/admin">Owner dashboard</a>
      <h1>Applications</h1>
      <form method="get">
        <label>
          Name, email, business or full application reference
          <input name="q" type="search" maxLength={200} defaultValue={q} />
        </label>
        <button>Search applications</button>
      </form>
      <p>
        Search currently covers applications within the latest 100 support
        records. A full reference searches its exact case even outside that
        window.
      </p>
      <p>
        Decision recording and automatic trainer access are awaiting the
        recovery-safe database release. Existing comments are not approval.
      </p>
      {data ? (
        <>
          {data.matches
            .filter((r) => r.id !== data.direct?.id)
            .map((r) => (
              <article key={r.id}>
                <h2>{r.name}</h2>
                <p>
                  {r.email} · {r.reference}
                </p>
                <p>
                  Case status: {r.status} · Reference: {r.id}
                </p>
                <p>
                  Applied:{" "}
                  <time dateTime={r.created_at}>
                    {new Date(r.created_at).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </time>
                </p>
                <p style={{ whiteSpace: "pre-wrap" }}>{r.message}</p>
                <a href={"/admin/applications?q=" + r.id}>
                  Open documents and case history
                </a>
              </article>
            ))}
          {data.direct && (
            <article>
              <h2>{selected?.name ?? `Case ${data.direct.id}`}</h2>
              {selected && (
                <p>
                  {selected.email} · {selected.reference}
                </p>
              )}
              <p>Reference: {data.direct.id}</p>
              <p>
                Applied:{" "}
                <time dateTime={data.direct.created_at}>
                  {new Date(data.direct.created_at).toLocaleString("en-GB", {
                    timeZone: "Europe/London",
                  })}
                </time>
              </p>
              <p>
                {data.direct.topic} · {data.direct.status}
              </p>
              <p style={{ whiteSpace: "pre-wrap" }}>{data.direct.message}</p>
              <fieldset disabled aria-describedby="decision-release-status">
                <legend>Application decision</legend>
                <p id="decision-release-status">
                  Decisions are unavailable until the recovery-safe database
                  release. No action below saves a decision or changes access.
                </p>
                <button type="button">Approve</button>{" "}
                <button type="button">Decline</button>{" "}
                <button type="button">Request More Information</button>
              </fieldset>
              <h3>Supporting documents</h3>
              {!data.direct.evidence.length && (
                <p>
                  No supporting files are attached. Review the applicant’s
                  statement and references above.
                </p>
              )}
              {data.direct.evidence.map((f) => (
                <ApplicationEvidence
                  key={f.id}
                  applicationId={data.direct!.id}
                  fileId={f.id}
                  caption={f.caption || "Supporting evidence"}
                />
              ))}
              <h3>Case history</h3>
              {!data.direct.events.length && (
                <p>No case updates have been recorded.</p>
              )}
              {data.direct.events.map((e) => (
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
          {!data.matches.length && !data.direct && (
            <p>
              No matching application in this window. Try its full reference to
              retrieve an older case.
            </p>
          )}
        </>
      ) : (
        <p role="alert">
          Application records are temporarily unavailable.{" "}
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
