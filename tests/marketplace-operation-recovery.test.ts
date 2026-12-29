// @vitest-environment jsdom
import { createElement as el, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProductOrderList } from "@/components/product-order-list";
import type { ProductOrder } from "@/modules/shop/domain";
import { WithdrawalForm } from "@/components/withdrawal-form";
import { AcademyMarketplace } from "@/components/academy/marketplace";
import {
  TrainerApplication,
  TrainerReply,
} from "@/components/academy/trainer-application";

const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("@/components/branded-link", () => ({ default: "a" }));
vi.mock("@/components/product-order-reply-helper", () => ({
  ProductOrderReplyHelper: () => null,
}));
vi.mock("@/components/academy/shared", () => ({
  useAcademy: () => ({
    data: { courses: [], trainers: [], catalogueUnavailable: true },
  }),
}));
let host: HTMLDivElement, root: Root;
const send = vi.fn();
const ok = (body: unknown, status = 200) => ({
  ok: true,
  status,
  json: async () => body,
});
beforeEach(() => {
  send.mockReset();
  navigation.refresh.mockReset();
  sessionStorage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", send);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const button = (label: string, n = 0) =>
  Array.from(host.querySelectorAll("button")).filter((b) =>
    b.textContent?.includes(label),
  )[n]!;
const click = async (label: string, n = 0) => {
  await act(async () => button(label, n).click());
};
async function fill(value: string, selector = "input") {
  const field = host.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(field),
      "value",
    )!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function orders(mode: "professional" | "customer" = "professional") {
  const initialOrders = ["first", "second"].map(
    (id) =>
      ({
        id,
        status: mode === "customer" ? "shipped" : "paid",
        professionalName: "Test salon",
        items: [],
        createdAt: "2026-12-01T00:00:00Z",
      }) as unknown as ProductOrder,
  );
  await act(async () =>
    root.render(el(ProductOrderList, { mode, initialOrders })),
  );
}
it("does not carry tracking to the next order or accept an unrelated shipment", async () => {
  await orders();
  await click("Add tracking");
  await fill("DPD");
  await fill("ABC123", '[aria-label="Tracking number"]');
  await click("Add tracking");
  expect(
    Array.from(host.querySelectorAll("input")).map((f) => f.value),
  ).toEqual(["", ""]);
  expect(button("Confirm shipped").disabled).toBe(true);
  await fill("Evri");
  await fill("E321", '[aria-label="Tracking number"]');
  const order = {
    id: "first",
    status: "shipped",
    trackingCarrier: "Evri",
    trackingNumber: "E321",
    shippedAt: "2026-12-10T00:00:00Z",
  };
  send
    .mockResolvedValueOnce(ok({ order }))
    .mockResolvedValueOnce(ok({ order: { ...order, id: "second" } }));
  await click("Confirm shipped");
  expect(host.querySelector("input")?.value).toBe("Evri");
  await click("Confirm shipped");
  expect(host.querySelector("input")).toBeNull();
  expect(host.querySelectorAll(".status-shipped")).toHaveLength(1);
});
it("keeps the refund reason on an unconfirmed response and sends only one request for two rapid clicks", async () => {
  await orders();
  await click("Cancel & refund");
  await fill("Missing stock");
  send.mockResolvedValueOnce(ok({})).mockResolvedValueOnce(ok({ saved: true }));
  const confirm = button("Confirm full refund");
  await act(async () => {
    confirm.click();
    confirm.click();
  });
  expect(send).toHaveBeenCalledOnce();
  expect(host.querySelector("input")?.value).toBe("Missing stock");
  expect(host.textContent).not.toContain("Refund started");
  await click("Confirm full refund");
  expect(host.textContent).toContain("Refund started");
  expect(host.textContent).not.toContain("Refund completed");
});
it("does not mark a different customer's parcel delivered", async () => {
  await orders("customer");
  send.mockResolvedValueOnce(
    ok({
      order: {
        id: "second",
        status: "delivered",
        deliveredAt: "2026-12-11T00:00:00Z",
      },
    }),
  );
  await click("Confirm delivery");
  expect(host.querySelectorAll(".status-shipped")).toHaveLength(2);
});
const wallet = () =>
  el(WithdrawalForm, {
    availablePence: 2000,
    withdrawalsBlocked: false,
    instantConfigured: true,
    instantBlocked: false,
  });
const payout = {
  id: "payout",
  kind: "standard",
  requestedPence: 1020,
  bankAmountPence: 1020,
  withdrawalFeePence: 0,
  status: "processing",
};
it("rejects precision loss and unexpected wallet confirmations while reusing the request key on retry", async () => {
  await act(async () => root.render(wallet()));
  for (const value of ["1e1", "10.201", "0x10", "0.99", "20.01"]) {
    await fill(value);
    expect(button("Standard").disabled).toBe(true);
  }
  await fill("10.20");
  for (const change of [
    { status: "unknown" },
    { kind: "instant" },
    { requestedPence: 1010 },
    { withdrawalFeePence: 10, bankAmountPence: 1010 },
    { id: "" },
  ]) {
    send.mockResolvedValueOnce(ok({ payout: { ...payout, ...change } }));
    await click("Standard");
    expect(host.textContent).toContain("Check Wallet history");
    expect(host.textContent).not.toContain("withdrawal started");
  }
  send.mockResolvedValueOnce(
    ok({ payout: { ...payout, status: "requested" } }, 202),
  );
  await click("Standard");
  expect(host.textContent).toContain("already being checked");
  expect(
    new Set(send.mock.calls.map((c) => JSON.parse(c[1].body).requestKey)).size,
  ).toBe(1);
  expect(sessionStorage.length).toBe(1);
  send.mockResolvedValueOnce(ok({ payout: { ...payout, status: "failed" } }));
  await click("Standard");
  expect(sessionStorage.length).toBe(0);
});
it("retries an unavailable Academy catalogue without offering a misleading filter reset", async () => {
  await act(async () => root.render(el(AcademyMarketplace, {})));
  expect(button("Clear filters")).toBeUndefined();
  const reload = vi.fn();
  const browser = window;
  try {
    vi.stubGlobal("window", { location: { reload } });
    await click("Retry loading courses");
    expect(reload).toHaveBeenCalledOnce();
  } finally {
    vi.stubGlobal("window", browser);
  }
  await fill("brows", 'input[type="search"]');
  await click("Clear filters");
  expect(button("Clear filters")).toBeUndefined();
  expect(button("Retry loading courses")).toBeDefined();
});
it("does not discard a trainer's application or reply on an ambiguous success", async () => {
  for (const Form of [TrainerApplication, TrainerReply]) {
    await act(async () => root.render(el(Form)));
    const form = host.querySelector("form")!;
    const submit = () =>
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    send.mockResolvedValueOnce(ok({}));
    await act(async () => {
      submit();
      submit();
    });
    expect(host.textContent).toContain("couldn’t confirm");
    expect(navigation.refresh).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledOnce();
    send.mockResolvedValueOnce(
      ok(Form === TrainerReply ? { saved: true } : { reference: "valid-ref" }),
    );
    await act(async () => {
      submit();
    });
    expect(navigation.refresh).toHaveBeenCalledOnce();
    navigation.refresh.mockClear();
    send.mockReset();
  }
});

it("keeps private digital purchases out of physical shipping actions", async () => {
  const order = {
    id: "private",
    fulfilmentKind: "digital",
    status: "paid",
    professionalName: "Seller",
    items: [],
    createdAt: "2026-12-01T00:00:00Z",
  } as unknown as ProductOrder;
  await act(async () =>
    root.render(
      el(ProductOrderList, { mode: "professional", initialOrders: [order] }),
    ),
  );
  expect(button("Add tracking")).toBeUndefined();
  expect(button("Mark processing")).toBeUndefined();
  expect(host.textContent).toContain("Private digital PDF");
});
