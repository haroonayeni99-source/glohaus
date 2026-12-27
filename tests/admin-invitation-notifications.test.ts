import { beforeEach, afterEach, it, expect, vi } from "vitest";
import type { Resend } from "resend";
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  send: vi.fn(),
  ready: false,
}));
vi.mock("@/modules/payments/worker", () => ({
  withPaymentWorker: async (work: (db: unknown) => unknown) =>
    work({ query: mocks.query }),
}));
vi.mock("@/modules/admin-permissions/management", () => ({
  adminDelegationReady: () => mocks.ready,
}));
import { deliverAdminInvitations } from "@/modules/admin-permissions/notifications";
const client = { emails: { send: mocks.send } } as unknown as Resend;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.ready = false;
});
afterEach(() => vi.restoreAllMocks());
it("never runs invitation delivery before complete delegation release readiness", async () => {
  expect(await deliverAdminInvitations(client, "from@example.test")).toEqual({
    processed: 0,
    accepted: 0,
  });
  expect(mocks.query).not.toHaveBeenCalled();
});
it("uses a stable provider idempotency key and preserves failed delivery for a leased retry", async () => {
  mocks.ready = true;
  mocks.query
    .mockResolvedValueOnce({
      rows: [
        {
          id: "job",
          invitation_id: "invite",
          email: "recipient@example.test",
          lease: "lease",
        },
      ],
    })
    .mockResolvedValue({ rows: [] });
  mocks.send.mockRejectedValue(Error("provider unavailable"));
  expect(await deliverAdminInvitations(client, "from@example.test")).toEqual({
    processed: 1,
    accepted: 0,
  });
  expect(mocks.send).toHaveBeenCalledWith(
    expect.objectContaining({
      to: "recipient@example.test",
      text: expect.stringContaining("/account/admin-invitations/invite"),
    }),
    { idempotencyKey: "glohaus-admin-invitation-job" },
  );
  expect(mocks.query).toHaveBeenLastCalledWith(
    "SELECT beauty.finish_admin_invitation_mail($1,$2,$3)",
    ["job", "lease", null],
  );
});
