/** Presentation-safe aggregates only. No customer identities or appointment details. */
export const grains = ["daily", "weekly", "monthly", "yearly"] as const;
export type Grain = (typeof grains)[number];
export const metrics = {
  gross: {
    label: "Gross booked revenue",
    unit: "money",
    help: "Service value of confirmed, completed and no-show appointments by London start date. Booked value, not money received.",
  },
  captured: {
    label: "Net captured payments",
    unit: "money",
    help: "Current captured less refunded payments for selected appointment dates, including customer fees. Not bank-settled revenue.",
  },
  earnings: {
    label: "Net earnings · recorded proceeds",
    unit: "money",
    help: "Professional journal proceeds and adjustments by recording date. Not settled profit; unrecorded costs and tax are excluded.",
  },
  deposits: {
    label: "Collected deposit balance",
    unit: "money",
    help: "Fully funded, unrefunded original deposits. Fully refunded deposits are zero; partial payment/refund allocation is unavailable.",
  },
  bookings: {
    label: "Total bookings",
    unit: "count",
    help: "Confirmed, completed, cancelled and no-show appointments. Abandoned payment holds are excluded.",
  },
  completed: {
    label: "Completed appointments",
    unit: "count",
    help: "Completed appointments by London start date.",
  },
  cancelled: {
    label: "Cancellations",
    unit: "count",
    help: "Cancelled appointments by London start date.",
  },
  noShows: {
    label: "No-shows",
    unit: "count",
    help: "Recorded no-shows by London start date.",
  },
  newCustomers: {
    label: "New customers",
    unit: "count",
    help: "First qualified paid completion with this professional falls in this period. Recorded disputes are excluded.",
  },
  returningCustomers: {
    label: "Returning customers",
    unit: "count",
    help: "Customers with a qualified paid completion before this period who complete again within it. Bucket counts are distinct, not additive.",
  },
  average: {
    label: "Average booking value",
    unit: "money",
    help: "Mean completed service value by London appointment date. Unavailable without completed appointments.",
  },
} as const;
export type Metric = keyof typeof metrics;
export type Values = Record<Metric, number | null>;
export type Day = { date: string; values: Values; completedValue: number };
export type CustomerPoint = {
  period: "current" | "previous";
  grain: Grain;
  date: string;
  newCustomers: number;
  returningCustomers: number;
};
export type Channel = {
  channel: string;
  available: boolean;
  bookings: number | null;
  customers: number | null;
  payingCustomers: number | null;
  netCapturedPence: number | null;
  visitors: null;
  conversion: null;
};
export type AnalyticsData = {
  period: { from: string; to: string };
  previousPeriod: { from: string; to: string };
  days: Day[];
  previousDays: Day[];
  totals: Values;
  previousTotals: Values;
  customerPoints: CustomerPoint[];
  retention: { value: number | null; eligible: number; returned: number };
  previousRetention: {
    value: number | null;
    eligible: number;
    returned: number;
  };
  outstanding: { knownPence: number; unreconciled: number };
  previousOutstanding: { knownPence: number; unreconciled: number };
  channels: Channel[];
};
export function shiftDay(day: string, n: number) {
  return new Date(Date.parse(day + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function previousPeriod(p: { from: string; to: string }) {
  const length =
    Math.round((Date.parse(p.to) - Date.parse(p.from)) / 86400000) + 1;
  return { from: shiftDay(p.from, -length), to: shiftDay(p.from, -1) };
}
export function bucket(day: string, grain: Grain) {
  if (grain === "yearly") return day.slice(0, 4) + "-01-01";
  if (grain === "monthly") return day.slice(0, 7) + "-01";
  if (grain === "weekly") {
    const dow = new Date(day + "T00:00:00Z").getUTCDay();
    return shiftDay(day, -((dow + 6) % 7));
  }
  return day;
}
const london = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateOf = (v: unknown) => london.format(new Date(String(v)));
const number = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v)
    ? v
    : typeof v === "string" && v !== "" && Number.isFinite(Number(v))
      ? Number(v)
      : null;
export function emptyValues(): Values {
  return {
    gross: 0,
    captured: 0,
    earnings: 0,
    deposits: 0,
    bookings: 0,
    completed: 0,
    cancelled: 0,
    noShows: 0,
    newCustomers: 0,
    returningCustomers: 0,
    average: null,
  };
}
export function periodDays(
  p: { from: string; to: string },
  bookings: Record<string, unknown>[],
  ledger: Record<string, unknown>[],
): Day[] {
  const days: Day[] = [];
  const count =
    Math.round((Date.parse(p.to) - Date.parse(p.from)) / 86400000) + 1;
  if (!Number.isFinite(count) || count < 1 || count > 367)
    throw new RangeError("Invalid analytics period");
  for (let i = 0; i < count; i++)
    days.push({
      date: shiftDay(p.from, i),
      values: emptyValues(),
      completedValue: 0,
    });
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const b of bookings) {
    const day = byDate.get(dateOf(b.startsAt));
    if (
      !day ||
      !["confirmed", "completed", "cancelled", "no_show"].includes(
        String(b.status),
      )
    )
      continue;
    const v = day.values;
    v.bookings!++;
    const price = number(b.serviceValuePence),
      captured = number(b.capturedPence),
      refunded = number(b.refundedPence);
    if (b.status !== "cancelled")
      v.gross = v.gross === null || price === null ? null : v.gross + price;
    v.captured =
      v.captured === null || captured === null || refunded === null
        ? null
        : v.captured + captured - refunded;
    if (b.status === "completed") {
      v.completed!++;
      if (price === null) day.completedValue = NaN;
      else day.completedValue += price;
    }
    if (b.status === "cancelled") v.cancelled!++;
    if (b.status === "no_show") v.noShows!++;
    const deposit = number(b.depositPence),
      payable = number(b.payableNowPence),
      total = number(b.customerTotalPence);
    let collected: number | null = 0;
    if (deposit === null || price === null) collected = null;
    else if (deposit > 0 && deposit < price) {
      if (captured === null || refunded === null) collected = null;
      else if (captured === 0 || refunded >= captured) collected = 0;
      else if (
        payable !== null &&
        total !== null &&
        total > 0 &&
        captured >= total &&
        refunded === 0
      )
        collected = Math.min(deposit, payable);
      else collected = null;
    }
    v.deposits =
      v.deposits === null || collected === null ? null : v.deposits + collected;
  }
  const accounts = new Set([
    "professional_pending",
    "professional_available",
    "professional_reserved",
    "professional_disputed",
  ]);
  for (const l of ledger) {
    if (
      !accounts.has(String(l.account)) ||
      !["payment", "proceeds_pending", "refund", "chargeback"].includes(
        String(l.kind),
      )
    )
      continue;
    const day = byDate.get(dateOf(l.recordedAt));
    if (!day) continue;
    const amount = number(l.amountPence);
    day.values.earnings =
      day.values.earnings === null || amount === null
        ? null
        : day.values.earnings + amount;
  }
  for (const d of days)
    d.values.average =
      d.values.completed && Number.isFinite(d.completedValue)
        ? Math.round(d.completedValue / d.values.completed)
        : null;
  return days;
}
export function totalDays(days: Day[]): Values {
  const total = emptyValues();
  for (const metric of Object.keys(metrics) as Metric[]) {
    if (metric === "average") continue;
    total[metric] = days.some((d) => d.values[metric] === null)
      ? null
      : days.reduce((n, d) => n + Number(d.values[metric]), 0);
  }
  const count = Number(total.completed);
  total.average =
    count && days.every((d) => Number.isFinite(d.completedValue))
      ? Math.round(days.reduce((n, d) => n + d.completedValue, 0) / count)
      : null;
  return total;
}
export function aggregateSeries(
  data: AnalyticsData,
  grain: Grain,
  metric: Metric,
) {
  const count = data.days.length;
  const map = new Map<
    string,
    {
      date: string;
      from: string;
      to: string;
      current: number | null;
      previous: number | null;
    }
  >();
  const pairs = [data.days, data.previousDays];
  for (let version = 0; version < 2; version++) {
    const grouped = new Map<string, Day[]>();
    for (const d of pairs[version]) {
      const aligned = version ? shiftDay(d.date, count) : d.date;
      const key = bucket(aligned, grain);
      const xs = grouped.get(key) || [];
      xs.push(d);
      grouped.set(key, xs);
    }
    for (const [date, days] of grouped) {
      const from = days[0].date,
        to = days.at(-1)!.date;
      const row = map.get(date) || {
        date,
        from: version ? shiftDay(from, count) : from,
        to: version ? shiftDay(to, count) : to,
        current: null,
        previous: null,
      };
      let value = totalDays(days)[metric];
      if (metric === "newCustomers" || metric === "returningCustomers")
        value =
          data.customerPoints.find(
            (x) =>
              x.period === (version ? "previous" : "current") &&
              x.grain === grain &&
              x.date === date,
          )?.[metric] ?? 0;
      row[version ? "previous" : "current"] = value;
      map.set(date, row);
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export const channelLabels: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  glohaus: "GLOHAUS marketplace",
  direct: "Direct booking links",
  qr: "QR codes",
  referral: "Customer referrals",
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  waiting_list: "Waiting list",
  other: "Other sources",
  unknown: "Unknown / unattributed",
};
export function change(current: number | null, previous: number | null) {
  return current === null || previous === null || previous === 0
    ? null
    : (100 * (current - previous)) / Math.abs(previous);
}
export function display(value: number | null, unit: string) {
  return value === null
    ? "Unavailable"
    : unit === "money"
      ? new Intl.NumberFormat("en-GB", {
          style: "currency",
          currency: "GBP",
          maximumFractionDigits: 2,
        }).format(value / 100)
      : new Intl.NumberFormat("en-GB").format(value);
}
