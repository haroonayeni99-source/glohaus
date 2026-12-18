import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("opens disputes in the existing shared protected booking detail route", () => {
  const source = readFileSync("src/app/professional/wallet/page.tsx", "utf8");
  expect(source).toContain("/account/bookings/${dispute.bookingId}");
  expect(source).not.toContain("/professional/bookings/${dispute.bookingId}");
  const detail = readFileSync("src/app/account/bookings/[id]/page.tsx", "utf8");
  expect(detail).toContain("bookingById");
  expect(detail).toContain("bookingPageChrome");
  const chrome = readFileSync("src/lib/booking-page-chrome.ts", "utf8");
  expect(chrome).toContain("pageAccount()");
  expect(chrome).toMatch(/withIdentity\(\s*result\.account\.authId/);
  expect(chrome).toContain("WHERE id=$1 AND professional_id=$2");
  expect(detail).toMatch(/withIdentity\(\s*account\.authId/);
});
