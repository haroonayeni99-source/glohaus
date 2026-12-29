// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/components/branded-link", () => ({ default: ({ children }: { children: React.ReactNode }) => React.createElement("span", {}, children) }));
import { CartManager } from "@/components/cart-manager";
const cart = { items: [{ productId: "product", professionalId: "seller", professionalName: "Seller", professionalSlug: "seller", imageAssetId: null, name: "Product", pricePence: 100, quantity: 2, available: true, inStockForQuantity: true }], totalPence: 200, itemCount: 2 };
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });
it("serialises quantity clear and checkout before React has committed disabled buttons and unlocks after a failed change", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let resolve!: (value: unknown) => void;
  const fetch = vi.fn().mockImplementationOnce(() => new Promise(r => { resolve = r; })).mockResolvedValue({ ok: true, json: async () => ({ cart: { items: [], totalPence: 0, itemCount: 0 } }) });
  vi.stubGlobal("fetch", fetch);
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(React.createElement(CartManager, { initialCart: cart })));
    const increase = host.querySelector<HTMLButtonElement>('[aria-label="Increase quantity"]')!;
    const clear = [...host.querySelectorAll("button")].find(b => b.textContent === "Clear cart")!;
    const checkout = [...host.querySelectorAll("button")].find(b => b.textContent?.toLowerCase().includes("checkout"))!;
    await act(async () => { increase.click(); clear.click(); checkout.click(); });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].method).toBe("PUT");
    await act(async () => { resolve({ ok: false, json: async () => ({ error: { code: "INVALID_REQUEST" } }) }); });
    expect(host.textContent).toContain("That quantity is not available");
    await act(async () => clear.click());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][1].method).toBe("DELETE");
    expect(host.textContent).toContain("Your cart is empty");
  } finally { await act(async () => root.unmount()); }
});
