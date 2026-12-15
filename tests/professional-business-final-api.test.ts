import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
const m = vi.hoisted(() => ({
  account: vi.fn(),
  query: vi.fn(),
  gate: vi.fn(),
  known: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount: m.account }));
vi.mock("@/modules/professional-business/repository", () => ({
  requireBusinessSuite: m.gate,
  knownClient: m.known,
}));
import { PUT as controls } from "@/app/api/v1/professional/business/controls/route";
import { POST as receipt } from "@/app/api/v1/professional/business/settlements/route";
import { POST as external } from "@/app/api/v1/professional/business/settlements/external/route";
import { POST as hold } from "@/app/api/v1/waiting-list/hold/route";
import { PUT as delivery } from "@/app/api/v1/waiting-list/preferences/route";
const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  m.account.mockImplementation((_role, work) =>
    work({ query: m.query }, { id, professionalId: id }),
  );
  m.query.mockResolvedValue({ rows: [{ professional_id: id, data: { id } }] });
});
afterEach(() => vi.resetAllMocks());
const req = (
  body: unknown,
  method = "POST",
  origin = "https://www.glohaus.shop",
) =>
  new Request(
    "https://www.glohaus.shop/api/v1/professional/business/controls",
    {
      method,
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
it("keeps writes same-origin and rejects actor IDs or claimed Stripe verification in payloads", async () => {
  expect(
    (
      await controls(
        req(
          { enabled: true, minimumCompleted: 3, maximumPricePence: 50000 },
          "PUT",
          "https://attacker.example",
        ),
      )
    ).status,
  ).toBe(403);
  expect(m.account).not.toHaveBeenCalled();
  expect(
    (
      await controls(
        req(
          {
            enabled: true,
            minimumCompleted: 3,
            maximumPricePence: 50000,
            professionalId: id,
          },
          "PUT",
        ),
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await receipt(
        req({
          id,
          bookingId: id,
          amountPence: 1200,
          method: "cash",
          receivedOn: "2026-12-15",
          note: "",
          receivedConfirmed: true,
          stripeVerified: true,
        }),
      )
    ).status,
  ).toBe(400);
  expect(m.query).not.toHaveBeenCalled();
});
it("requires the professional release gate before any payment record write", async () => {
  m.gate.mockImplementation(() => {
    throw new AccessError("UNAVAILABLE", 409);
  });
  expect(
    (
      await receipt(
        req({
          id,
          bookingId: id,
          amountPence: 1200,
          method: "cash",
          receivedOn: "2026-12-15",
          note: "",
          receivedConfirmed: true,
        }),
      )
    ).status,
  ).toBe(409);
  expect(m.account).toHaveBeenCalledWith("professional", expect.any(Function));
  expect(m.query).not.toHaveBeenCalled();
});
it("requires actual-receipt acknowledgement and never accepts an external receipt as a booking settlement", async () => {
  expect(
    (
      await external(
        req({
          id,
          amountPence: 1200,
          method: "cash",
          receivedOn: "2026-12-15",
          note: "",
          description: "External visit",
          receivedConfirmed: false,
        }),
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await external(
        req({
          id,
          amountPence: 1200,
          method: "cash",
          receivedOn: "2026-12-15",
          note: "",
          description: "External visit",
          receivedConfirmed: true,
          bookingId: id,
        }),
      )
    ).status,
  ).toBe(400);
  expect(m.query).not.toHaveBeenCalled();
});
it("requires a customer account for exclusive claims and personal delivery settings", async () => {
  m.account.mockRejectedValueOnce(new AccessError("UNAUTHENTICATED", 401));
  expect((await hold(req({ offerId: id }))).status).toBe(401);
  m.account.mockRejectedValueOnce(new AccessError("UNAUTHENTICATED", 401));
  expect(
    (await delivery(req({ emailEnabled: false, pushEnabled: false }, "PUT")))
      .status,
  ).toBe(401);
  expect(m.account).toHaveBeenLastCalledWith("customer", expect.any(Function));
});
