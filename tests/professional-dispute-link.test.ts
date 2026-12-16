import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("opens disputes in the existing shared protected booking detail route", () => {
  const source = readFileSync("src/app/professional/wallet/page.tsx", "utf8");
  expect(source).toContain("/account/bookings/${dispute.bookingId}");
  expect(source).not.toContain("/professional/bookings/${dispute.bookingId}");
  const detail = readFileSync("src/app/account/bookings/[id]/page.tsx", "utf8");
  expect(detail).toContain("bookingById");
  expect(detail).toContain("pageAccount");
});
