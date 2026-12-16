import { PGlite } from "@electric-sql/pglite";
import { expect, it, vi } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { professionalToday } from "@/modules/dashboard/repository";
import type { SqlClient } from "@/modules/accounts/repository";
it("retains London/DST and owner boundaries while using the existing booking range index", async () => {
  const owner = "11111111-1111-4111-8111-111111111111",
    other = "22222222-2222-4222-8222-222222222222";
  const query = vi.fn(async (statement: string, params?: unknown[]) => {
    expect(statement).toContain("professional_id=$1");
    expect(params).toEqual([owner]);
    return { rows: [] };
  });
  await professionalToday({ query } as unknown as SqlClient, owner);
  const current = query.mock.calls[0][0];
  const a = current.indexOf("AND starts_at >="),
    b = current.indexOf("AND (status IN");
  expect(a).toBeGreaterThan(0);
  expect(b).toBeGreaterThan(a);
  const legacy =
    current.slice(0, a) +
    "AND (starts_at AT TIME ZONE 'Europe/London')::date=(now() AT TIME ZONE 'Europe/London')::date " +
    current.slice(b);
  const sql = (s: string) => s.replaceAll("now()", "$2::timestamptz");
  const db = new PGlite();
  try {
    await db.exec(
      `CREATE SCHEMA beauty; CREATE TABLE beauty.bookings(id uuid PRIMARY KEY,professional_id uuid,service_name text,customer_name text,starts_at timestamptz,ends_at timestamptz,status text,hold_expires_at timestamptz); CREATE INDEX bookings_professional_start_id ON beauty.bookings(professional_id,starts_at,id); INSERT INTO beauty.bookings SELECT md5(i::text)::uuid,'${owner}','Synthetic service','Synthetic record','2020-01-01 00:00Z'::timestamptz+i*interval '1 hour','2020-01-01 01:00Z'::timestamptz+i*interval '1 hour','confirmed',NULL FROM generate_series(0,99999) i; INSERT INTO beauty.bookings VALUES('${other}','${other}','Other owner','Private fixture','2027-03-28 12:00Z','2027-03-28 13:00Z','confirmed',NULL); ANALYZE beauty.bookings;`,
    );
    for (const [anchor, hours] of [
      ["2027-03-28T12:00:00Z", 23],
      ["2027-10-31T12:00:00Z", 25],
      ["2027-12-16T12:00:00Z", 24],
    ] as const) {
      const before = await db.query(sql(legacy), [owner, anchor]),
        after = await db.query(sql(current), [owner, anchor]);
      expect(after.rows).toEqual(before.rows);
      expect(after.rows).toHaveLength(hours);
    }
    const anchor = "2027-03-28T12:00:00Z",
      samples = [];
    for (const [version, statement] of [
      ["before", legacy],
      ["after", current],
    ])
      for (let i = 0; i < 3; i++) {
        const result = await db.query<{
          "QUERY PLAN": Array<{ Plan: unknown; "Execution Time": number }>;
        }>("EXPLAIN (ANALYZE,FORMAT JSON) " + sql(statement), [owner, anchor]);
        const plan = result.rows[0]["QUERY PLAN"][0];
        if (version === "after") {
          expect(JSON.stringify(plan.Plan)).toContain(
            "bookings_professional_start_id",
          );
          expect(JSON.stringify(plan.Plan)).toContain("starts_at");
        }
        samples.push({
          version,
          executionMs: plan["Execution Time"],
          plan: plan.Plan,
        });
      }
    await mkdir("reports/loading", { recursive: true });
    await writeFile(
      "reports/loading/dashboard-query-measurements.json",
      JSON.stringify(
        {
          method:
            "Actual application query on an isolated PGlite PostgreSQL fixture with 100,000 synthetic owner records plus one other-owner boundary record and the existing production index definition. Not production latency or authenticated acceptance. London spring/fall/winter results match the old predicate exactly; owner boundaries retained.",
          samples,
        },
        null,
        2,
      ),
    );
  } finally {
    await db.close();
  }
}, 30000);
