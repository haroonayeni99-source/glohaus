// @vitest-environment jsdom
import React from "react";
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
it("flow follows framework pending state without click timers or fake completion", () => {
  state.pending = false;
  expect(
    renderToStaticMarkup(React.createElement(Link, { href: "/shop" }, "Shop")),
  ).not.toContain("gh-navigation-flow");
  state.pending = true;
  expect(
    renderToStaticMarkup(React.createElement(Link, { href: "/shop" }, "Shop")),
  ).toContain("gh-navigation-flow");
  state.pending = false;
  expect(
    renderToStaticMarkup(React.createElement(Link, { href: "/shop" }, "Shop")),
  ).not.toContain("gh-navigation-flow");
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
