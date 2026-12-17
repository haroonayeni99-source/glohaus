import { expect, it, vi } from "vitest";
import { professionalWalletPage } from "@/modules/finance/wallet-page";
it("preserves ordered reconciliation before one owner-scoped snapshot and fails closed", async () => {
  const data = {
    wallet: { availablePence: 731 },
    payouts: { totalPaidPence: 241, history: [] },
    disputes: null,
    pricing: { planName: "Existing" },
    access: { verified: false },
    hasStripeAccount: false,
  };
  const query = vi
    .fn()
    .mockResolvedValue({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ released: 0 }] })
    .mockResolvedValueOnce({ rows: [{ released: 0 }] })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [data] });
  expect(await professionalWalletPage({ query }, "owner-a")).toEqual({
    ...data,
    disputes: { counts: { open: 0, won: 0, lost: 0 }, disputes: [] },
  });
  expect(query.mock.calls).toHaveLength(4);
  expect(query.mock.calls.slice(0, 3).map((x) => x[0])).toEqual([
    "SELECT beauty.release_my_mature_product_proceeds() AS released",
    "SELECT beauty.release_my_mature_booking_proceeds() AS released",
    "SELECT beauty.recover_my_outstanding_obligation()",
  ]);
  expect(query.mock.calls[3][1]).toEqual(["owner-a"]);
  expect(query.mock.calls[3][0]).toContain("WHERE professional_id=$1");
  query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [] });
  await expect(professionalWalletPage({ query }, "owner-b")).rejects.toThrow(
    "Wallet records unavailable",
  );
});
