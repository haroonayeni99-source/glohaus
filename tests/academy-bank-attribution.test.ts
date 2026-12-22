import { beforeEach, expect, it, vi } from "vitest";
import type Stripe from "stripe";
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  retrieve: vi.fn(),
  transactions: vi.fn(),
  transfer: vi.fn(),
}));
vi.mock("@/modules/payments/worker", () => ({
  withPaymentWorker: async (fn: (db: unknown) => unknown) =>
    fn({ query: mocks.query }),
}));
import { attributeAcademyPayout } from "@/modules/academy/bank-attribution";
const client = {
  payouts: { retrieve: mocks.retrieve },
  balanceTransactions: { list: mocks.transactions },
  transfers: { retrieve: mocks.transfer },
} as unknown as Stripe;
const plan = { bookingId: "booking", transferId: "tr_1", amount: 8500 };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.query.mockResolvedValue({ rows: [{ data: [plan] }] });
  mocks.retrieve.mockResolvedValue({
    id: "po_1",
    status: "paid",
    automatic: true,
    livemode: false,
    currency: "gbp",
    method: "standard",
  });
  mocks.transactions.mockResolvedValue({
    data: [{ id: "txn_1", source: "py_1", net: 8500, currency: "gbp" }],
    has_more: false,
  });
  mocks.transfer.mockResolvedValue({
    id: "tr_1",
    amount: 8500,
    currency: "gbp",
    livemode: false,
    destination: "acct_1",
    destination_payment: "py_1",
    metadata: { academy_booking: "booking" },
  });
});
it("attributes only canonical payout membership in the correct connected account", async () => {
  await attributeAcademyPayout(client, "acct_1", "po_1");
  expect(mocks.transactions).toHaveBeenCalledWith(
    { payout: "po_1", limit: 100 },
    { stripeAccount: "acct_1" },
  );
  expect(mocks.query).toHaveBeenLastCalledWith(
    expect.stringContaining("academy_bank_result"),
    ["booking", "acct_1", "tr_1", "po_1", "paid", "automatic_membership"],
  );
});
it("does not guess attribution from matching totals or an untagged manual payout", async () => {
  mocks.transactions.mockResolvedValue({
    data: [{ id: "txn_2", source: "py_unrelated", net: 8500, currency: "gbp" }],
    has_more: false,
  });
  await attributeAcademyPayout(client, "acct_1", "po_1");
  expect(mocks.query).toHaveBeenCalledTimes(1);
  mocks.retrieve.mockResolvedValue({
    id: "po_1",
    amount: 8500,
    status: "paid",
    automatic: false,
    livemode: false,
    currency: "gbp",
    method: "standard",
    metadata: {},
  });
  await attributeAcademyPayout(client, "acct_1", "po_1");
  expect(mocks.query).toHaveBeenCalledTimes(2);
});
it("uses current canonical status so a delayed paid event cannot undo a bank failure", async () => {
  mocks.retrieve.mockResolvedValue({
    id: "po_1",
    status: "failed",
    automatic: true,
    livemode: false,
    currency: "gbp",
    method: "standard",
  });
  await attributeAcademyPayout(client, "acct_1", "po_1");
  expect(mocks.query.mock.calls.at(-1)?.[1][4]).toBe("failed");
});
it("refuses cross-account transfers and live payout objects", async () => {
  mocks.transfer.mockResolvedValue({
    livemode: false,
    currency: "gbp",
    destination: "acct_other",
    metadata: { academy_booking: "booking" },
    amount: 8500,
  });
  await expect(
    attributeAcademyPayout(client, "acct_1", "po_1"),
  ).rejects.toThrow("BANK_TRANSFER_MISMATCH");
  mocks.retrieve.mockResolvedValue({ livemode: true });
  await expect(
    attributeAcademyPayout(client, "acct_1", "po_1"),
  ).rejects.toThrow("BANK_PAYOUT_MISMATCH");
  expect(mocks.query).toHaveBeenCalledTimes(2);
});
