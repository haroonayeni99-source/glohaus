// Explicit synthetic design data. Never imported by production routes.
import {
  periodDays,
  totalDays,
  previousPeriod,
  shiftDay,
  bucket,
  grains,
  type AnalyticsData,
  type CustomerPoint,
  channelLabels,
} from "@/modules/professional-business/analytics-model";
export function analyticsFixture(): AnalyticsData {
  const period = { from: "2026-12-01", to: "2026-12-14" },
    prior = previousPeriod(period);
  const sample = (from: string, factor: number) => {
    const bookings: Record<string, unknown>[] = [],
      ledger: Record<string, unknown>[] = [];
    for (let i = 0; i < 14; i++) {
      const date = shiftDay(from, i);
      for (let j = 0; j < (i % 3) + 1; j++) {
        const value = (3000 + (i % 5) * 700) * factor;
        bookings.push({
          startsAt: date + "T12:00:00Z",
          status: i === 3 ? "cancelled" : i === 6 ? "no_show" : "completed",
          serviceValuePence: value,
          depositPence: 1000,
          payableNowPence: 1000,
          customerTotalPence: 1100,
          capturedPence: 1100,
          refundedPence: 0,
        });
        ledger.push({
          recordedAt: date + "T13:00:00Z",
          kind: "payment",
          account: "professional_pending",
          amountPence: Math.round(value * 0.85),
        });
      }
    }
    return { bookings, ledger };
  };
  const a = sample(period.from, 1),
    b = sample(prior.from, 0.85),
    days = periodDays(period, a.bookings, a.ledger),
    previousDays = periodDays(prior, b.bookings, b.ledger),
    totals = totalDays(days),
    previousTotals = totalDays(previousDays);
  totals.newCustomers = 7;
  totals.returningCustomers = 9;
  previousTotals.newCustomers = 5;
  previousTotals.returningCustomers = 7;
  const points: CustomerPoint[] = [];
  for (const grain of grains)
    for (const per of ["current", "previous"] as const) {
      for (const date of new Set(days.map((d) => bucket(d.date, grain))))
        points.push({
          grain,
          period: per,
          date,
          newCustomers: grain === "daily" ? 1 : grain === "weekly" ? 3 : 7,
          returningCustomers:
            grain === "daily" ? 1 : grain === "weekly" ? 4 : 9,
        });
    }
  return {
    period,
    previousPeriod: prior,
    days,
    previousDays,
    totals,
    previousTotals,
    customerPoints: points,
    retention: { value: 62.5, eligible: 8, returned: 5 },
    previousRetention: { value: 50, eligible: 8, returned: 4 },
    outstanding: { knownPence: 17000, unreconciled: 1 },
    previousOutstanding: { knownPence: 12000, unreconciled: 0 },
    channels: Object.keys(channelLabels).map((channel, i) => ({
      channel,
      available: !["glohaus", "referral"].includes(channel),
      bookings: !["glohaus", "referral"].includes(channel)
        ? [8, 5, 0, 6, 4, 0, 0, 0, 1, 1, 2][i]
        : null,
      customers: !["glohaus", "referral"].includes(channel)
        ? [7, 4, 0, 5, 4, 0, 0, 0, 1, 1, 2][i]
        : null,
      payingCustomers: !["glohaus", "referral"].includes(channel)
        ? [6, 3, 0, 4, 4, 0, 0, 0, 1, 1, 1][i]
        : null,
      netCapturedPence: !["glohaus", "referral"].includes(channel)
        ? [23000, 16000, 0, 14000, 11000, 0, 0, 0, 3000, 3000, 4000][i]
        : null,
      visitors: null,
      conversion: null,
    })),
  };
}
