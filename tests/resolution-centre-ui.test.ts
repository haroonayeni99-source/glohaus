// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { ResolutionCentre } from "@/components/resolution-centre";
vi.mock("@/components/branded-link", () => ({
  default: ({
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    createElement("a", props, children),
}));
const element = document.createElement("div");
document.body.append(element);
let root: ReturnType<typeof createRoot> | undefined;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  vi.unstubAllGlobals();
});
const item = {
  key: "academy-case:1",
  id: "1",
  source: "academy",
  source_id: "booking",
  kind: "refund",
  title: "Braiding class",
  status: "open",
  reason: "Please review training evidence",
  amount_pence: null,
  updated_at: "2026-12-22T01:00:00.000Z",
  href: "/academy/bookings",
};
it("shows current cases, requests Owner scoping and follows the exclusive pagination cursor", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ cases: [item], hasMore: true }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        cases: [{ ...item, key: "academy-case:2", id: "2" }],
        hasMore: false,
      }),
    });
  vi.stubGlobal("fetch", fetch);
  root = createRoot(element);
  await act(async () =>
    root!.render(createElement(ResolutionCentre, { owner: true })),
  );
  expect(fetch.mock.calls[0][0]).toBe("/api/v1/resolution-centre?owner=1");
  expect(element.textContent).toContain("Braiding class");
  const more = Array.from(element.querySelectorAll("button")).find(
    (b) => b.textContent === "Load more cases",
  )!;
  await act(async () => more.click());
  expect(fetch.mock.calls[1][0]).toContain("key=academy-case%3A1");
  expect(element.querySelectorAll("article")).toHaveLength(2);
});
it("recovers from an initial request failure through Refresh", async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error("timeout"))
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ cases: [item], hasMore: false }),
    });
  vi.stubGlobal("fetch", fetch);
  root = createRoot(element);
  await act(async () => root!.render(createElement(ResolutionCentre)));
  expect(element.textContent).toContain("Cases could not be loaded");
  const button = Array.from(element.querySelectorAll("button")).find(
    (b) => b.textContent === "Refresh",
  )!;
  expect(button.disabled).toBe(false);
  await act(async () => button.click());
  expect(element.textContent).toContain("Braiding class");
  expect(element.textContent).not.toContain("Cases could not be loaded");
});
