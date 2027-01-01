// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
import { OwnerAdminSearch } from "@/components/owner-admin-search";
it("finds and opens standalone Owner tools without a dashboard fragment", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        React.createElement(OwnerAdminSearch, {
          users: [],
          professionals: [],
          bookings: [],
          owner: true,
        }),
      ),
    );
    const input = host.querySelector("input")!;
    for (const [query, path] of [
      ["trainer approval", "applications"],
      ["academy", "academy"],
      ["feature control", "releases"],
    ]) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )!.set!.call(input, query);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      const button = Array.from(host.querySelectorAll("button")).find((x) =>
        x.textContent?.includes(
          path === "applications"
            ? "Applications"
            : path === "academy"
              ? "Academy Management"
              : "Feature & Release Control",
        ),
      )!;
      expect(button).toBeTruthy();
      await act(async () => {
        if (path === "academy")
          input.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
          );
        else button.click();
      });
      expect(router.push).toHaveBeenLastCalledWith("/admin/" + path);
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
