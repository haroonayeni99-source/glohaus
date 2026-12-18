import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { analyticsIntelligenceSql } from "@/modules/professional-business/analytics-repository";
it("keeps ownership, consented sources and non-additive customer cohorts accurate", async () => {
  const db = new PGlite();
  const pro = "11111111-1111-4111-8111-111111111111",
    other = "22222222-2222-4222-8222-222222222222";
  try {
    await db.exec(
      `CREATE SCHEMA beauty;CREATE TABLE beauty.bookings(id uuid PRIMARY KEY,professional_id uuid,customer_id uuid,starts_at timestamptz,completed_at timestamptz,status text);CREATE TABLE beauty.payments(booking_id uuid,captured_pence integer,refunded_pence integer);CREATE TABLE beauty.business_booking_sources(booking_id uuid,professional_id uuid,channel text);CREATE FUNCTION beauty.my_booking_dispute_overview() RETURNS jsonb LANGUAGE sql AS $$SELECT '{"disputes":[]}'::jsonb$$;`,
    );
    const rows = [
      ["1", pro, "a", "2026-03-01"],
      ["2", pro, "a", "2026-03-24"],
      ["3", pro, "a", "2026-03-26"],
      ["4", pro, "b", "2026-03-25"],
      ["5", pro, "b", "2026-03-26"],
      ["6", other, "z", "2026-03-25"],
    ];
    for (const [id, owner, client, day] of rows) {
      await db.query(
        `INSERT INTO beauty.bookings VALUES(md5($1)::uuid,$2::uuid,md5($3)::uuid,$4::date+interval '12 hours',$4::date+interval '13 hours','completed')`,
        [id, owner, client, day],
      );
      await db.query(`INSERT INTO beauty.payments VALUES(md5($1)::uuid,$2,0)`, [
        id,
        owner === pro ? 1000 : 999999,
      ]);
    }
    await db.query(
      `INSERT INTO beauty.business_booking_sources VALUES(md5('2')::uuid,$1,'instagram'),(md5('6')::uuid,$2,'tiktok')`,
      [pro, other],
    );
    const r = await db.query<{
      data: {
        totals: {
          period: string;
          new_customers: number;
          returning_customers: number;
        }[];
        points: {
          period: string;
          grain: string;
          date: string;
          returningCustomers: number;
        }[];
        channels: {
          channel: string;
          bookings: number;
          netCapturedPence: number;
        }[];
        retentions: { period: string; eligible: number; returned: number }[];
      };
    }>(analyticsIntelligenceSql, [
      pro,
      "2026-03-24",
      "2026-03-30",
      "2026-03-17",
    ]);
    const d = r.rows[0].data;
    expect(d.totals.find((x) => x.period === "current")).toMatchObject({
      new_customers: 1,
      returning_customers: 1,
    });
    expect(
      d.points.find(
        (x) =>
          x.period === "current" &&
          x.grain === "weekly" &&
          x.date === "2026-03-23",
      )?.returningCustomers,
    ).toBe(1);
    expect(d.channels.reduce((s, c) => s + c.bookings, 0)).toBe(4);
    expect(d.channels.reduce((s, c) => s + c.netCapturedPence, 0)).toBe(4000);
    expect(d.channels.some((c) => c.channel === "tiktok")).toBe(false);
    expect(d.retentions.find((x) => x.period === "current")).toMatchObject({
      eligible: 1,
      returned: 1,
    });
  } finally {
    await db.close();
  }
});
