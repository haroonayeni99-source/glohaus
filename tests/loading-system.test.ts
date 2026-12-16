// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", () => ({
  default: ({ children, ...p }: React.ComponentProps<"a">) =>
    React.createElement("a", p, children),
  useLinkStatus: () => state,
}));
import Link from "@/components/branded-link";
import { LoadingSkeleton, ActionLoading } from "@/components/loading-system";
it("flow stays outside transformed navigation and clears with the framework lifecycle", async () => {
  const host = document.createElement("div");
  host.style.transform = "translateX(0)";
  document.body.append(host);
  const root = createRoot(host);
  state.pending = false;
  await act(async () =>
    root.render(React.createElement(Link, { href: "/shop" }, "Shop")),
  );
  expect(document.querySelector(".gh-navigation-flow")).toBeNull();
  state.pending = true;
  await act(async () =>
    root.render(React.createElement(Link, { href: "/shop" }, "Shop")),
  );
  expect(document.querySelector(".gh-navigation-flow")?.parentElement).toBe(
    document.body,
  );
  expect(host.querySelector(".gh-navigation-flow")).toBeNull();
  state.pending = false;
  await act(async () =>
    root.render(React.createElement(Link, { href: "/shop" }, "Shop")),
  );
  expect(document.querySelector(".gh-navigation-flow")).toBeNull();
  await act(async () => root.unmount());
  host.remove();
});

it.each(["list", "cards", "finance", "profile", "portfolio"] as const)(
  "renders a data-free %s placeholder with one status",
  (layout) => {
    const html = renderToStaticMarkup(
      React.createElement(LoadingSkeleton, { layout }),
    );
    expect(html).toContain(`gh-skeleton--${layout}`);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).not.toContain("glohaus-intro");
  },
);
it("action keeps the original action label and removes busy state on completion", () => {
  expect(
    renderToStaticMarkup(
      React.createElement(ActionLoading, { busy: true }, "Save"),
    ),
  ).toContain('aria-busy="true"');
  const idle = renderToStaticMarkup(
    React.createElement(ActionLoading, { busy: false }, "Saved"),
  );
  expect(idle).not.toContain("glohaus-loading-dots");
  expect(idle).toContain("Saved");
});
