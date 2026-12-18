import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
import { offplatformReport } from "./final-repository";
import {
  periodDays,
  totalDays,
  previousPeriod,
  channelLabels,
  type AnalyticsData,
  type CustomerPoint,
  type Channel,
} from "./analytics-model";
/** Owner filter applies to every base relation. Only anonymous aggregates leave this module. */
export const analyticsIntelligenceSql = `
 WITH bounds AS (SELECT $2::date AS current_first,$3::date AS current_last,$4::date AS previous_first,
 ($2::date-$4::date)::integer AS shift),
 disputed AS MATERIALIZED (SELECT (x->>'bookingId')::uuid AS id FROM jsonb_array_elements(beauty.my_booking_dispute_overview()->'disputes') x),
 qualified AS MATERIALIZED (
 SELECT b.id,b.customer_id,b.completed_at FROM beauty.bookings b JOIN beauty.payments p ON p.booking_id=b.id
 WHERE b.professional_id=$1 AND b.status='completed' AND b.completed_at<=now() AND p.captured_pence>p.refunded_pence
 AND NOT EXISTS(SELECT 1 FROM disputed d WHERE d.id=b.id)),
 first_visits AS (SELECT customer_id,min(completed_at) AS first_at FROM qualified GROUP BY customer_id),
 visits AS (
 SELECT q.customer_id,q.completed_at,f.first_at,(q.completed_at AT TIME ZONE 'Europe/London')::date AS day,
 CASE WHEN q.completed_at>= (z.current_first::timestamp AT TIME ZONE 'Europe/London') THEN 'current' ELSE 'previous' END AS period
 FROM qualified q JOIN first_visits f USING(customer_id) CROSS JOIN bounds z
 WHERE q.completed_at >= (z.previous_first::timestamp AT TIME ZONE 'Europe/London')
 AND q.completed_at < ((z.current_last+1)::timestamp AT TIME ZONE 'Europe/London')),
 totals AS(SELECT period,count(DISTINCT customer_id) FILTER(WHERE completed_at=first_at) AS new_customers,
 count(DISTINCT customer_id) FILTER(WHERE first_at < ((CASE WHEN period='current' THEN z.current_first ELSE z.previous_first END)::timestamp AT TIME ZONE 'Europe/London')) AS returning_customers
 FROM visits CROSS JOIN bounds z GROUP BY period),
 points AS (SELECT period,g.grain,to_char(date_trunc(g.trunc,(day+CASE WHEN period='previous' THEN z.shift ELSE 0 END)::timestamp),'YYYY-MM-DD') AS date,
 count(DISTINCT customer_id) FILTER(WHERE completed_at=first_at) AS "newCustomers",
 count(DISTINCT customer_id) FILTER(WHERE first_at < ((CASE WHEN period='current' THEN z.current_first ELSE z.previous_first END)::timestamp AT TIME ZONE 'Europe/London')) AS "returningCustomers"
 FROM visits CROSS JOIN bounds z CROSS JOIN (VALUES('daily','day'),('weekly','week'),('monthly','month'),('yearly','year')) g(grain,trunc)
 GROUP BY period,g.grain,g.trunc,date),
 appointment_window AS MATERIALIZED(
 SELECT b.id,b.customer_id,coalesce(s.channel,'unknown') AS channel,coalesce(p.captured_pence,0) AS captured,coalesce(p.refunded_pence,0) AS refunded
 FROM beauty.bookings b CROSS JOIN bounds z
 LEFT JOIN beauty.business_booking_sources s ON s.booking_id=b.id AND s.professional_id=$1
 LEFT JOIN beauty.payments p ON p.booking_id=b.id
 WHERE b.professional_id=$1 AND b.status IN('confirmed','completed','cancelled','no_show')
 AND b.starts_at>=(z.current_first::timestamp AT TIME ZONE 'Europe/London') AND b.starts_at<((z.current_last+1)::timestamp AT TIME ZONE 'Europe/London')),
 retention_windows AS(SELECT 'current' AS period,current_first AS first_day,current_last AS last_day FROM bounds UNION ALL SELECT 'previous',previous_first,current_first-1 FROM bounds),
 retentions AS(SELECT w.period,count(f.customer_id) AS eligible,count(f.customer_id) FILTER(WHERE EXISTS(SELECT 1 FROM qualified n WHERE n.customer_id=f.customer_id AND n.completed_at>f.first_at AND n.completed_at<=f.first_at+interval '30 days')) AS returned
 FROM retention_windows w LEFT JOIN first_visits f ON f.first_at>=(w.first_day::timestamp AT TIME ZONE 'Europe/London') AND f.first_at<((w.last_day+1)::timestamp AT TIME ZONE 'Europe/London') AND f.first_at<=now()-interval '30 days' GROUP BY w.period),
 channels AS(SELECT channel,count(*) AS bookings,count(DISTINCT customer_id) AS customers,
 count(DISTINCT customer_id) FILTER(WHERE captured>refunded) AS "payingCustomers",sum(captured-refunded) AS "netCapturedPence"
 FROM appointment_window GROUP BY channel)
 SELECT jsonb_build_object('totals',coalesce((SELECT jsonb_agg(t) FROM totals t),'[]'::jsonb),
 'points',coalesce((SELECT jsonb_agg(p) FROM points p),'[]'::jsonb),
 'channels',coalesce((SELECT jsonb_agg(c) FROM channels c),'[]'::jsonb), 'retentions',coalesce((SELECT jsonb_agg(r) FROM retentions r),'[]'::jsonb)) AS data`;
export async function professionalAnalytics(
  db: SqlClient,
  pro: string,
  period: { from: string; to: string },
): Promise<AnalyticsData> {
  const prior = previousPeriod(period);
  // Sequential on one authenticated transaction connection; bounded statements reuse existing RPCs.
  const read = async (p: { from: string; to: string }) =>
    (
      await db.query<{
        data: {
          bookings: Record<string, unknown>[];
          ledger: Record<string, unknown>[];
        };
      }>("SELECT beauty.my_business_statement($1,$2) AS data", [p.from, p.to])
    ).rows[0]?.data;
  const current = await read(period),
    previous = await read(prior);
  if (!current || !previous) throw Error("Analytics unavailable");
  const intelligence = (
    await db.query<{
      data: {
        retentions: { period: string; eligible: number; returned: number }[];
        totals: {
          period: string;
          new_customers: number;
          returning_customers: number;
        }[];
        points: CustomerPoint[];
        channels: {
          channel: string;
          bookings: number;
          customers: number;
          payingCustomers: number;
          netCapturedPence: number;
        }[];
      };
    }>(analyticsIntelligenceSql, [pro, period.from, period.to, prior.from])
  ).rows[0]?.data;
  if (!intelligence) throw Error("Analytics unavailable");
  const outstanding = await offplatformReport(db, period.from, period.to),
    previousOutstanding = await offplatformReport(db, prior.from, prior.to);
  const days = periodDays(period, current.bookings, current.ledger),
    previousDays = periodDays(prior, previous.bookings, previous.ledger);
  const totals = totalDays(days),
    previousTotals = totalDays(previousDays);
  for (const [label, t] of [
    ["current", totals],
    ["previous", previousTotals],
  ] as const) {
    const c = intelligence.totals.find((x) => x.period === label);
    t.newCustomers = Number(c?.new_customers || 0);
    t.returningCustomers = Number(c?.returning_customers || 0);
  }
  const hasAttribution = intelligence.channels.some(
    (c) => c.channel !== "unknown",
  );
  const channels: Channel[] = Object.keys(channelLabels).map((channel) => {
    const c = intelligence.channels.find((x) => x.channel === channel);
    const available =
      !!c ||
      channel === "unknown" ||
      (hasAttribution && !["glohaus", "referral"].includes(channel));
    return {
      channel,
      available,
      bookings: available ? Number(c?.bookings || 0) : null,
      customers: available ? Number(c?.customers || 0) : null,
      payingCustomers: available ? Number(c?.payingCustomers || 0) : null,
      netCapturedPence: available ? Number(c?.netCapturedPence || 0) : null,
      visitors: null,
      conversion: null,
    };
  });
  const retention = (label: string) => {
    const r = intelligence.retentions.find((x) => x.period === label);
    if (!r) throw Error("Retention unavailable");
    return {
      value: r.eligible ? (100 * r.returned) / r.eligible : null,
      eligible: Number(r.eligible),
      returned: Number(r.returned),
    };
  };
  return {
    period,
    previousPeriod: prior,
    days,
    previousDays,
    totals,
    previousTotals,
    customerPoints: intelligence.points,
    retention: retention("current"),
    previousRetention: retention("previous"),
    outstanding: {
      knownPence: outstanding.knownOutstandingPence,
      unreconciled: outstanding.unreconciledBookings,
    },
    previousOutstanding: {
      knownPence: previousOutstanding.knownOutstandingPence,
      unreconciled: previousOutstanding.unreconciledBookings,
    },
    channels,
  };
}
