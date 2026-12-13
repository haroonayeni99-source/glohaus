// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import {
  ClientNotes,
  ExpenseForm,
  WaitingListForm,
} from "@/components/professional-business/forms";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
let cleanup = async () => {};
afterEach(async () => {
  await cleanup();
  vi.unstubAllGlobals();
});
it("renders labelled controls and retains private notes across failed saves", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ error: { code: "UNAVAILABLE" } }, { status: 503 }),
    )
    .mockResolvedValueOnce(Response.json({ version: 1 }));
  vi.stubGlobal("fetch", fetcher);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  await act(async () =>
    root.render(
      React.createElement(
        "main",
        null,
        React.createElement(ClientNotes, {
          id: "11111111-1111-4111-8111-111111111111",
          note: "Private fixture",
          version: 0,
        }),
        React.createElement(ExpenseForm),
        React.createElement(WaitingListForm, {
          serviceId: "11111111-1111-4111-8111-111111111111",
        }),
      ),
    ),
  );
  const textarea = host.querySelector("textarea")!;
  expect(textarea.getAttribute("aria-label")).toBe("Private business note");
  expect(textarea.value).toBe("Private fixture");
  const form = textarea.closest("form")!;
  await act(async () =>
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    ),
  );
  expect(host.querySelector("[role=status]")?.textContent).toContain(
    "Could not save",
  );
  expect(textarea.value).toBe("Private fixture");
  await act(async () =>
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    ),
  );
  expect(host.querySelector("[role=status]")?.textContent).toContain(
    "Private note saved",
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(
    host.querySelector('input[type="checkbox"]')?.hasAttribute("required"),
  ).toBe(true);
});
