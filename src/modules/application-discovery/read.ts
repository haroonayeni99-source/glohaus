import type { SqlClient } from "@/modules/accounts/repository";
import type { SupportRequest } from "@/modules/support/domain";
import type { SupportCase } from "@/modules/support/cases";
import { supportInbox } from "@/modules/support/repository";
export async function discoverApplications(
  db: SqlClient,
  q: string,
  source?: { requests: SupportRequest[]; limited: boolean },
) {
  const query = q.trim().slice(0, 200),
    rows = source?.requests ?? (await supportInbox(db));
  const applications = rows.filter((r) =>
    /^(Academy application: (independent trainer|training organisation|partnership)|Professional application: verification)$/.test(
      r.reference,
    ),
  );
  const matches = applications.filter((r) =>
    [r.id, r.name, r.email, r.reference, r.message].some((v) =>
      v.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  let direct: SupportCase | null = null;
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      query,
    )
  )
    direct = await db
      .query<{ data: SupportCase }>(
        "SELECT beauty.support_case($1,NULL,true) AS data",
        [query],
      )
      .then((r) => r.rows[0]?.data ?? null)
      .catch((error: unknown) => {
        // The scoped case reader uses 42501/FORBIDDEN for a missing or
        // inaccessible ticket. Keep other lookup failures visible as outages.
        if (
          error instanceof Error &&
          error.message === "FORBIDDEN" &&
          (!("code" in error) || error.code === "42501")
        )
          return null;
        throw error;
      });
  return { matches, direct, limited: source?.limited ?? true };
}
export type Discovery = {
  matches: SupportRequest[];
  direct: SupportCase | null;
  limited: boolean;
};
