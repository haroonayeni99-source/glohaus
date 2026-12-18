import { expect, it } from "vitest";
import {
  periodDays,
  totalDays,
  previousPeriod,
  bucket,
  change,
} from "@/modules/professional-business/analytics-model";
it("keeps partial payment allocation unavailable and journals separate from booking dates", () => {
  const p = { from: "2026-10-25", to: "2026-10-26" };
  const bookings = [
    {
      startsAt: "2026-10-25T00:30:00Z",
      status: "completed",
      serviceValuePence: 10000,
      depositPence: 2000,
      payableNowPence: 2000,
      customerTotalPence: 2100,
      capturedPence: 2100,
      refundedPence: 0,
    },
    {
      startsAt: "2026-10-25T02:30:00Z",
      status: "confirmed",
      serviceValuePence: 5000,
      depositPence: 1000,
      payableNowPence: 1000,
      customerTotalPence: 1100,
      capturedPence: 500,
      refundedPence: 0,
    },
  ];
  const rows = periodDays(p, bookings, [
    {
      recordedAt: "2026-10-26T12:00:00Z",
      kind: "payment",
      account: "professional_pending",
      amountPence: 1800,
    },
    {
      recordedAt: "2026-10-26T12:00:00Z",
      kind: "reserve",
      account: "professional_reserved",
      amountPence: 999,
    },
  ]);
  expect(rows[0].values.deposits).toBeNull();
  expect(rows[0].values.earnings).toBe(0);
  expect(rows[1].values.earnings).toBe(1800);
  expect(totalDays(rows).gross).toBe(15000);
  expect(totalDays(rows).average).toBe(10000);
});
it("does not count abandoned holds or duplicate transfers as income", () => {
  const rows = periodDays(
    { from: "2026-03-29", to: "2026-03-29" },
    [
      {
        startsAt: "2026-03-29T12:00:00Z",
        status: "payment_pending",
        serviceValuePence: 10000,
      },
    ],
    [],
  );
  expect(totalDays(rows).gross).toBe(0);
  expect(totalDays(rows).bookings).toBe(0);
  expect(totalDays(rows).average).toBeNull();
  expect(change(100, 0)).toBeNull();
});
it("uses equal-length leap-day comparisons and Monday weeks", () => {
  expect(previousPeriod({ from: "2024-02-01", to: "2024-02-29" })).toEqual({
    from: "2024-01-03",
    to: "2024-01-31",
  });
  expect(bucket("2026-03-29", "weekly")).toBe("2026-03-23");
});
