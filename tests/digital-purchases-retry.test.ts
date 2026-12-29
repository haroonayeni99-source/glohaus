// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { DigitalProductDownloads } from "@/components/digital-product-downloads";

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });
it("distinguishes unavailable purchases from empty purchases and retries the request", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fetch = vi.fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true, json: async () => [{ id: "delivery", orderId: "order", name: "Purchased guide", filename: "guide.pdf", accessedAt: null }] });
  vi.stubGlobal("fetch", fetch);
  const container = document.createElement("div"); document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(React.createElement(DigitalProductDownloads)));
    expect(container.textContent).toContain("currently unavailable");
    expect(container.textContent).not.toContain("No downloadable");
    await act(async () => container.querySelector("button")!.click());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Purchased guide");
    expect(container.textContent).not.toContain("currently unavailable");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/api/v1/account/digital-products/delivery");
  } finally { await act(async () => root.unmount()); }
});
