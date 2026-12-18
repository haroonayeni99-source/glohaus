"use client";
import { useMemo, useState, useTransition, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/branded-link";
import { ActionLoading } from "@/components/action-loading";
import {
  aggregateSeries,
  metrics,
  grains,
  display,
  change,
  shiftDay,
  channelLabels,
  type AnalyticsData,
  type Metric,
  type Grain,
} from "@/modules/professional-business/analytics-model";
import "./analytics.css";
function Chart({
  data,
  metric,
  grain,
  compare,
}: {
  data: AnalyticsData;
  metric: Metric;
  grain: Grain;
  compare: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(980);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setWidth(Math.max(260, Math.min(980, element.clientWidth))),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const points = useMemo(
    () => aggregateSeries(data, grain, metric),
    [data, grain, metric],
  );
  const [selection, setSelection] = useState(0);
  const selected = Math.min(selection, Math.max(0, points.length - 1));
  const values = points
    .flatMap((p) => [p.current, ...(compare ? [p.previous] : [])])
    .filter((v): v is number => v !== null);
  const min = Math.min(0, ...values),
    max = Math.max(1, ...values),
    x = (i: number) => 64 + i * ((width - 80) / Math.max(1, points.length - 1)),
    y = (v: number) => 230 - ((v - min) / (max - min)) * 190;
  const lines = (key: "current" | "previous") => {
    const segments: string[] = [];
    let path = "";
    points.forEach((p, i) => {
      const v = p[key];
      if (v === null) {
        if (path) segments.push(path);
        path = "";
      } else path += `${path ? "L" : "M"}${x(i)},${y(v)} `;
    });
    if (path) segments.push(path);
    return segments;
  };
  const row = points[selected];
  const length = data.days.length;
  return (
    <div
      className="gh-chart"
      ref={host}
      tabIndex={0}
      role="group"
      aria-label={`${metrics[metric].label} interactive chart. Use left and right arrow keys to review values, or select table view.`}
      onKeyDown={(e) => {
        if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          setSelection(
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? points.length - 1
                : Math.max(
                    0,
                    Math.min(
                      points.length - 1,
                      selected + (e.key === "ArrowRight" ? 1 : -1),
                    ),
                  ),
          );
        }
      }}
    >
      <div className="gh-chart-key">
        <span>Selected period</span>
        {compare && <span>Previous equal-length period</span>}
      </div>
      <svg
        viewBox={`0 0 ${width} 280}`}
        role="img"
        aria-label={`${metrics[metric].label}: ${display(data.totals[metric], metrics[metric].unit)}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setSelection(
            Math.max(
              0,
              Math.min(
                points.length - 1,
                Math.round(
                  ((((e.clientX - r.left) / r.width) * width - 64) /
                    (width - 80)) *
                    (points.length - 1),
                ),
              ),
            ),
          );
        }}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1="64"
              x2={width - 16}
              y1={y(min + (max - min) * f)}
              y2={y(min + (max - min) * f)}
              className="gh-chart-grid"
            />
            <text x="6" y={y(min + (max - min) * f) + 4}>
              {metrics[metric].unit === "money"
                ? new Intl.NumberFormat("en-GB", {
                    notation: "compact",
                    maximumFractionDigits: 1,
                    style: "currency",
                    currency: "GBP",
                  }).format((min + (max - min) * f) / 100)
                : Math.round(min + (max - min) * f)}
            </text>
          </g>
        ))}
        {compare &&
          lines("previous").map((d, i) => (
            <path key={i} d={d} className="gh-chart-previous" />
          ))}
        {lines("current").map((d, i) => (
          <path key={i} d={d} className="gh-chart-current" />
        ))}
        {row?.current !== null && row && (
          <circle
            cx={x(selected)}
            cy={y(row.current)}
            r="4"
            className="gh-chart-dot"
          />
        )}
        <text x="64" y="268">
          {data.period.from}
        </text>
        <text x={width - 16} y="268" textAnchor="end">
          {data.period.to}
        </text>
      </svg>
      <p className="gh-chart-value" aria-live="polite">
        {row && (
          <>
            {row.from}
            {row.to !== row.from ? ` – ${row.to}` : ""}:{" "}
            <strong>{display(row.current, metrics[metric].unit)}</strong>
            {compare && (
              <>
                {" "}
                · Previous ({shiftDay(row.from, -length)}
                {row.to !== row.from
                  ? ` – ${shiftDay(row.to, -length)}`
                  : ""}): {display(row.previous, metrics[metric].unit)}
              </>
            )}
          </>
        )}
      </p>
      {values.length === 0 && (
        <p role="status">
          No reliable values are available for this metric. Use the table to
          inspect missing data.
        </p>
      )}
    </div>
  );
}
export function AnalyticsView({
  data,
  ownerPreview = false,
}: {
  data: AnalyticsData;
  ownerPreview?: boolean;
}) {
  const basePath = ownerPreview
    ? "/professional/analytics-preview"
    : "/professional/business/analytics";
  const apiPath = ownerPreview
    ? "/api/v1/professional/analytics-preview"
    : "/api/v1/professional/business/analytics";
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [metric, setMetric] = useState<Metric>("gross"),
    [grain, setGrain] = useState<Grain>("daily"),
    [view, setView] = useState("graph"),
    [compare, setCompare] = useState(true);
  const series = useMemo(
    () => aggregateSeries(data, grain, metric),
    [data, grain, metric],
  );
  const primary: Metric[] = ["gross", "earnings", "bookings", "average"];
  const days = data.days.length;
  const presets = [
    { label: "Day", from: data.period.to },
    { label: "Week", from: shiftDay(data.period.to, -6) },
    { label: "Month", from: data.period.to.slice(0, 7) + "-01" },
    { label: "Year", from: data.period.to.slice(0, 4) + "-01-01" },
  ];
  const observed = data.channels.filter(
    (c) => c.available && (c.bookings || c.channel === "unknown"),
  );
  const maxBookings = Math.max(1, ...observed.map((c) => c.bookings || 0));
  const download = `${apiPath}?from=${data.period.from}&to=${data.period.to}&format=csv&grain=${grain}&metric=${metric}`;
  return (
    <main id="main" className="pro-main pro-management-page gh-analytics">
      <h1>Analytics</h1>
      <p className="gh-analytics-caption">Your business, over time.</p>
      {ownerPreview && (
        <p role="status" className="gh-analytics-caption">
          Owner preview · Your own professional records only. Public access
          remains closed.
        </p>
      )}
      <nav
        className="gh-analytics-presets"
        aria-label="Analytics reporting periods"
      >
        {presets.map((p) => (
          <Link key={p.label} href={`?from=${p.from}&to=${data.period.to}`}>
            {p.label}
          </Link>
        ))}
      </nav>
      <details className="gh-analytics-dates">
        <summary>Custom date range</summary>
        <form
          key={`${data.period.from}:${data.period.to}`}
          className="gh-analytics-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const q = new URLSearchParams({
              from: String(f.get("from")),
              to: String(f.get("to")),
            });
            startTransition(() => router.push(`${basePath}?${q}`));
          }}
        >
          <label>
            From
            <input
              type="date"
              name="from"
              defaultValue={data.period.from}
              required
            />
          </label>
          <label>
            To
            <input
              type="date"
              name="to"
              defaultValue={data.period.to}
              required
            />
          </label>
          <button className="button" disabled={pending}>
            <ActionLoading busy={pending} matched={pending}>
              {pending ? "Updating…" : "Update period"}
            </ActionLoading>
          </button>
        </form>
      </details>
      <dl className="gh-analytics-summary">
        {primary.map((m) => {
          const delta = change(data.totals[m], data.previousTotals[m]);
          return (
            <div key={m}>
              <dt>{metrics[m].label}</dt>
              <dd>{display(data.totals[m], metrics[m].unit)}</dd>
              <small>
                {delta === null
                  ? `Previous: ${display(data.previousTotals[m], metrics[m].unit)}`
                  : `${delta > 0 ? "+" : ""}${delta.toFixed(1)}% versus previous period`}
              </small>
            </div>
          );
        })}
      </dl>
      <section className="gh-analytics-panel" aria-label="Business performance">
        <div className="gh-chart-head">
          <div>
            <h2>Business performance</h2>
            <p className="gh-analytics-caption">
              {data.period.from} – {data.period.to} · London dates
            </p>
          </div>
          <div className="gh-analytics-view" aria-label="Analytics view">
            <button
              type="button"
              aria-pressed={view === "graph"}
              onClick={() => setView("graph")}
            >
              Graph
            </button>
            <button
              type="button"
              aria-pressed={view === "table"}
              onClick={() => setView("table")}
            >
              Table
            </button>
          </div>
        </div>
        <div className="gh-analytics-toolbar">
          <label>
            Metric
            <select
              aria-label="Metric"
              value={metric}
              onChange={(e) => setMetric(e.target.value as Metric)}
            >
              {Object.entries(metrics).map(([key, m]) => (
                <option key={key} value={key}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Group by
            <select
              aria-label="Group by"
              value={grain}
              onChange={(e) => setGrain(e.target.value as Grain)}
            >
              {grains.map((g) => (
                <option key={g} value={g}>
                  {g[0].toUpperCase() + g.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Comparison</span>
            <span>
              <input
                type="checkbox"
                checked={compare}
                onChange={(e) => setCompare(e.target.checked)}
              />{" "}
              Previous {days} days
            </span>
          </label>
        </div>
        <p className="gh-analytics-caption">{metrics[metric].help}</p>
        {view === "graph" ? (
          <Chart data={data} metric={metric} grain={grain} compare={compare} />
        ) : (
          <div className="gh-analytics-table-wrap">
            <table>
              <caption>
                {metrics[metric].label} · {grain}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Selected</th>
                  {compare && (
                    <>
                      <th scope="col">Previous period</th>
                      <th scope="col">Previous value</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {series.map((p) => (
                  <tr key={p.date}>
                    <th scope="row">
                      {p.from} – {p.to}
                    </th>
                    <td>{display(p.current, metrics[metric].unit)}</td>
                    {compare && (
                      <>
                        <td>
                          {shiftDay(p.from, -days)} – {shiftDay(p.to, -days)}
                        </td>
                        <td>{display(p.previous, metrics[metric].unit)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section aria-label="Customers and retention">
        <h2>Customer intelligence</h2>
        <dl className="gh-analytics-summary">
          <div>
            <dt>New customers</dt>
            <dd>{display(data.totals.newCustomers, "count")}</dd>
            <small>First qualified paid completion</small>
          </div>
          <div>
            <dt>Returning customers</dt>
            <dd>{display(data.totals.returningCustomers, "count")}</dd>
            <small>Customers established before this period</small>
          </div>
          <div>
            <dt>30-day retention</dt>
            <dd>
              {data.retention.value === null
                ? "Unavailable"
                : `${data.retention.value.toFixed(1)}%`}
            </dd>
            <small>
              {data.retention.returned} returned / {data.retention.eligible}{" "}
              mature customers · previous{" "}
              {data.previousRetention.value === null
                ? "unavailable"
                : data.previousRetention.value.toFixed(1) + "%"}
            </small>
          </div>
          <div>
            <dt>Known outstanding payments</dt>
            <dd>{display(data.outstanding.knownPence, "money")}</dd>
            <small>
              {data.outstanding.unreconciled
                ? `${data.outstanding.unreconciled} bookings need reconciliation; excluded`
                : "Current balances for selected appointment dates"}
            </small>
          </div>
        </dl>
      </section>
      <section aria-label="Customer acquisition">
        <h2>Where bookings come from</h2>
        <p className="gh-analytics-caption">
          Consented booking-link attribution. Unknown or unconsented origin is
          never inferred. Captured amounts include customer fees and are current
          payment snapshots, not profit.
        </p>
        <div className="gh-analytics-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Recorded source</th>
                <th scope="col">Bookings</th>
                <th scope="col">Customers</th>
                <th scope="col">Paying customers</th>
                <th scope="col">Net captured</th>
              </tr>
            </thead>
            <tbody>
              {observed.map((c) => (
                <tr key={c.channel}>
                  <th scope="row">
                    {channelLabels[c.channel] || c.channel}
                    <div className="gh-channel-bar" aria-hidden>
                      <span
                        style={{
                          width: `${(100 * (c.bookings || 0)) / maxBookings}%`,
                        }}
                      />
                    </div>
                  </th>
                  <td>{display(c.bookings, "count")}</td>
                  <td>{display(c.customers, "count")}</td>
                  <td>{display(c.payingCustomers, "count")}</td>
                  <td>{display(c.netCapturedPence, "money")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details>
          <summary>Other channels and data availability</summary>
          <div className="gh-analytics-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Recorded bookings</th>
                  <th>Visitors / conversion</th>
                </tr>
              </thead>
              <tbody>
                {data.channels.map((c) => (
                  <tr key={c.channel}>
                    <th scope="row">{channelLabels[c.channel] || c.channel}</th>
                    <td>
                      {c.available
                        ? display(c.bookings, "count")
                        : "Unavailable — not recorded"}
                    </td>
                    <td>Unavailable — no reliable visitor denominator</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="gh-analytics-caption">
            Zero means no recorded attributed bookings, not zero channel
            traffic. Marketplace and referral origins are unavailable unless
            explicitly recorded; they are not assigned to unknown bookings. A
            customer may appear in more than one channel, so channel customer
            counts must not be added together.
          </p>
        </details>
      </section>
      <details>
        <summary>All figures and definitions</summary>
        <dl>
          {(Object.keys(metrics) as Metric[]).map((m) => (
            <div key={m}>
              <dt>{metrics[m].label}</dt>
              <dd>
                {display(data.totals[m], metrics[m].unit)} · previous{" "}
                {display(data.previousTotals[m], metrics[m].unit)}
              </dd>
            </div>
          ))}
        </dl>
        <ul>
          {Object.entries(metrics).map(([key, m]) => (
            <li key={key}>
              <strong>{m.label}:</strong> {m.help}
            </li>
          ))}
        </ul>
        <p>
          Customer metrics use completion dates, financial journal figures use
          recording dates, and appointment snapshots use start dates. Qualified
          customers require positive net captured payment, completed
          appointments and no recorded dispute. Returning customers predate the
          selected window. Retention includes only first visits at least 30 days
          old. No matured cohort means unavailable, not 0%. Off-platform
          payments remain separately labelled in Finances. Previous-period
          comparisons use equal-length date windows, not assumed calendar month
          equivalence.
        </p>
      </details>
      <nav className="gh-analytics-downloads" aria-label="Analytics reports">
        <a href={download}>Download analytics CSV</a>
        {!ownerPreview && (
          <>
            <a
              href={`/api/v1/professional/business/reports?from=${data.period.from}&to=${data.period.to}&format=pdf`}
            >
              Financial statement PDF
            </a>
            <Link href="/professional/business/finance">Financial records</Link>
            <Link
              href={`/professional/business/reports?from=${data.period.from}&to=${data.period.to}`}
            >
              Detailed business report
            </Link>
          </>
        )}
        <Link href="/professional/performance">Business Hub & referrals</Link>
      </nav>
    </main>
  );
}
