// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, it, expect, vi } from "vitest";
import {
  RecordPayment,
  WaitingDeliveryPreferences,
} from "@/components/professional-business/final-forms";
import {
  recordedPaymentSchema,
  externalReceiptSchema,
} from "@/modules/professional-business/final-domain";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
let cleanup = async () => {};
afterEach(async () => {
  await cleanup();
  vi.unstubAllGlobals();
});
async function render(element: React.ReactNode) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  await act(async () => root.render(element));
  return host;
}
it("retains a real-receipt form and idempotency key after a failed save and posts the strict settlement contract", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ error: { code: "UNAVAILABLE" } }, { status: 503 }),
    )
    .mockResolvedValueOnce(Response.json({ saved: true }));
  vi.stubGlobal("fetch", fetcher);
  const host = await render(
    React.createElement(RecordPayment, {
      bookingId: "11111111-1111-4111-8111-111111111111",
      maximum: 4500,
    }),
  );
  (host.querySelector("[name=amount]") as HTMLInputElement).value = "12.00";
  (host.querySelector("[name=confirmed]") as HTMLInputElement).checked = true;
  const form = host.querySelector("form")!;
  await act(async () =>
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    ),
  );
  expect((host.querySelector("[name=amount]") as HTMLInputElement).value).toBe(
    "12.00",
  );
  await act(async () =>
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    ),
  );
  const a = JSON.parse(fetcher.mock.calls[0][1].body),
    b = JSON.parse(fetcher.mock.calls[1][1].body);
  expect(a.id).toBe(b.id);
  expect(recordedPaymentSchema.parse(b).amountPence).toBe(1200);
  expect(b.applyToBalance).toBe(true);
});
it("records a standalone external receipt without a booking or Stripe verification field", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ saved: true }));
  vi.stubGlobal("fetch", fetcher);
  const host = await render(
    React.createElement(RecordPayment, { bookingId: null, maximum: null }),
  );
  (host.querySelector("[name=amount]") as HTMLInputElement).value = "24.50";
  (host.querySelector("[name=description]") as HTMLInputElement).value =
    "External manicure";
  (host.querySelector("[name=confirmed]") as HTMLInputElement).checked = true;
  await act(async () =>
    host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(fetcher.mock.calls[0][0]).toContain("/settlements/external");
  const p = externalReceiptSchema.parse(
    JSON.parse(fetcher.mock.calls[0][1].body),
  );
  expect(p.amountPence).toBe(2450);
  expect("bookingId" in p).toBe(false);
  expect(host.textContent).toContain(
    "Stripe transactions and balances are unchanged",
  );
});
it("posts independent waiting-list channel preferences without changing general appointment settings", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ saved: true }));
  vi.stubGlobal("fetch", fetcher);
  const host = await render(
    React.createElement(WaitingDeliveryPreferences, {
      emailEnabled: false,
      pushEnabled: false,
    }),
  );
  await act(async () =>
    host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    emailEnabled: false,
    pushEnabled: false,
  });
  expect(fetcher.mock.calls[0][0]).toBe("/api/v1/waiting-list/preferences");
});
