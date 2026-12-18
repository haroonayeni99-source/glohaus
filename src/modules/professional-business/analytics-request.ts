import { statementPeriod, csv } from "./domain";
import {
  previousPeriod,
  grains,
  metrics,
  aggregateSeries,
  channelLabels,
  type AnalyticsData,
  type Metric,
  type Grain,
} from "./analytics-model";
export function analyticsPeriod(q: URLSearchParams) {
  const p = statementPeriod(q);
  if (!p) return null;
  const prior = previousPeriod(p);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(prior.from) ||
    Number(prior.from.slice(0, 4)) < 1
  )
    return null;
  return p;
}
export function analyticsCsv(
  data: AnalyticsData,
  grain: Grain,
  metric: Metric,
) {
  const rows: unknown[][] = [
    ["section", "label", "from", "to", "selected", "previous", "unit"],
    [
      "period",
      "Equal-length comparison",
      data.period.from,
      data.period.to,
      data.previousPeriod.from,
      data.previousPeriod.to,
      "London dates",
    ],
  ];
  for (const [key, m] of Object.entries(metrics))
    rows.push([
      "summary",
      m.label,
      data.period.from,
      data.period.to,
      data.totals[key as Metric] ?? "Unavailable",
      data.previousTotals[key as Metric] ?? "Unavailable",
      m.unit === "money" ? "pence" : m.unit,
    ]);
  for (const p of aggregateSeries(data, grain, metric))
    rows.push([
      "trend",
      metrics[metric].label,
      p.from,
      p.to,
      p.current ?? "Unavailable",
      p.previous ?? "Unavailable",
      metrics[metric].unit === "money" ? "pence" : "count",
    ]);
  rows.push([
    "retention",
    "30-day mature cohort",
    data.period.from,
    data.period.to,
    data.retention.value ?? "Unavailable",
    data.previousRetention.value ?? "Unavailable",
    "percent",
  ]);
  rows.push([
    "outstanding",
    "Current known balances for appointment dates",
    data.period.from,
    data.period.to,
    data.outstanding.knownPence,
    data.previousOutstanding.knownPence,
    "pence; not historical balance snapshots",
  ]);
  rows.push([
    "outstanding",
    "Excluded unreconciled bookings",
    data.period.from,
    data.period.to,
    data.outstanding.unreconciled,
    data.previousOutstanding.unreconciled,
    "count",
  ]);
  for (const c of data.channels) {
    for (const [label, value, unit] of [
      ["Recorded bookings", c.bookings, "count"],
      ["Customers", c.customers, "distinct within channel"],
      ["Paying customers", c.payingCustomers, "distinct within channel"],
      [
        "Net captured incl customer fees",
        c.netCapturedPence,
        "pence; payment snapshot",
      ],
      ["Visitors", null, "unavailable"],
      [
        "Visitor conversion",
        null,
        "unavailable; no reliable visitor denominator",
      ],
    ] as const)
      rows.push([
        "source",
        `${channelLabels[c.channel] || c.channel}: ${label}`,
        data.period.from,
        data.period.to,
        c.available && value !== null ? value : "Unavailable",
        "",
        "" + unit,
      ]);
  }
  for (const m of Object.values(metrics))
    rows.push(["definition", m.label, "", "", m.help, "", ""]);
  return csv(rows);
}
export function analyticsControls(q: URLSearchParams) {
  const grain = q.get("grain") || "daily",
    metric = q.get("metric") || "gross";
  return (grains as readonly string[]).includes(grain) &&
    Object.hasOwn(metrics, metric)
    ? { grain: grain as Grain, metric: metric as Metric }
    : null;
}
