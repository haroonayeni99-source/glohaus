import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  context: vi.fn(),
  worker: vi.fn(),
  create: vi.fn(),
  retrieve: vi.fn(),
  link: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (_: unknown, fn: (db: unknown) => unknown) =>
    fn({ query: mocks.context }),
}));
vi.mock("@/modules/payments/worker", () => ({
  withPaymentWorker: async (fn: (db: unknown) => unknown) =>
    fn({ query: mocks.worker }),
}));
vi.mock("@/modules/academy/payments", () => ({
  academyProcessor: () => ({
    accounts: { create: mocks.create, retrieve: mocks.retrieve },
    accountLinks: { create: mocks.link },
  }),
}));
import {
  trainerOnboarding,
  trainerConnectStatus,
} from "@/modules/academy/connect";
const trainer = "00000000-0000-4000-8000-000000000001";
const account = {
  id: "acct_test",
  country: "GB",
  metadata: { glohaus_academy_trainer: trainer },
  controller: {
    fees: { payer: "application" },
    losses: { payments: "application" },
    stripe_dashboard: { type: "express" },
  },
  capabilities: { transfers: "active" },
  payouts_enabled: false,
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.context.mockResolvedValue({
    rows: [
      {
        data: {
          trainerId: trainer,
          accountId: null,
          requestedAt: new Date().toISOString(),
        },
      },
    ],
  });
  mocks.create.mockResolvedValue(account);
  mocks.retrieve.mockResolvedValue(account);
  mocks.link.mockResolvedValue({
    url: "https://connect.stripe.com/setup/test",
  });
});
it("uses a stable creation key, stores the canonical binding and returns only the onboarding URL", async () => {
  expect(await trainerOnboarding("https://qa.example.test")).toEqual({
    url: "https://connect.stripe.com/setup/test",
  });
  expect(mocks.create.mock.calls[0][1]).toEqual({
    idempotencyKey: "academy-connect-" + trainer,
  });
  expect(mocks.worker).toHaveBeenCalledWith(
    expect.stringContaining("academy_connect_result"),
    [trainer, "acct_test", true, false],
  );
  expect(mocks.link.mock.calls[0][0]).toMatchObject({
    return_url: "https://qa.example.test/academy/train?payments=returned",
  });
});
it("does not create another account after an uncertain creation exceeds the idempotency window", async () => {
  mocks.context.mockResolvedValue({
    rows: [
      {
        data: {
          trainerId: trainer,
          accountId: null,
          requestedAt: new Date(Date.now() - 24 * 3600000).toISOString(),
        },
      },
    ],
  });
  await expect(trainerOnboarding("https://qa.example.test")).rejects.toThrow();
  expect(mocks.create).not.toHaveBeenCalled();
});
it("reuses an existing binding and rejects another trainer’s canonical account before issuing a link", async () => {
  mocks.context.mockResolvedValue({
    rows: [
      {
        data: { trainerId: trainer, accountId: "acct_test", requestedAt: null },
      },
    ],
  });
  await trainerOnboarding("https://qa.example.test");
  expect(mocks.create).not.toHaveBeenCalled();
  mocks.retrieve.mockResolvedValue({
    ...account,
    metadata: { glohaus_academy_trainer: "other" },
  });
  await expect(trainerConnectStatus()).rejects.toThrow();
  expect(mocks.link).toHaveBeenCalledTimes(1);
});
