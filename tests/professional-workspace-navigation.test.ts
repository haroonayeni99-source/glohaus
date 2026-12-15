// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/navigation", () => ({
  usePathname: () => "/professional/business/settlements",
}));
vi.mock("next/link", () => ({
  default: ({
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement("a", props, children),
}));
import {
  workspaceDestination,
  WorkspaceNavigation,
} from "@/components/professional-business/workspace-navigation";
import { BusinessSections } from "@/components/professional-business/overview";
describe("professional workspace navigation", () => {
  it("maps related workflows to their section without hiding existing tools", () => {
    expect(workspaceDestination("/professional/business/contacts")).toBe(
      "/professional/clients",
    );
    expect(workspaceDestination("/professional/business/settlements")).toBe(
      "/professional/business/finance",
    );
    expect(workspaceDestination("/professional/business/controls")).toBe(
      "/professional/business/protection",
    );
    expect(workspaceDestination("/professional/clients/owned-client")).toBe(
      "/professional/clients",
    );
    expect(workspaceDestination("/professional/orders")).toBe(
      "/professional/tools",
    );
  });
  it("provides current section, labelled navigation and all six real destinations", () => {
    const root = document.createElement("div");
    root.innerHTML = renderToStaticMarkup(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(WorkspaceNavigation),
        React.createElement(BusinessSections),
      ),
    );
    expect(
      root.querySelectorAll(
        'nav[aria-label="Six business management sections"] a',
      ),
    ).toHaveLength(6);
    expect(
      root
        .querySelector('.pro-workspace-sidebar a[aria-current="page"]')
        ?.getAttribute("href"),
    ).toBe("/professional/business/finance");
    expect(
      root.querySelector('.pro-workspace-bottom a[aria-current="page"]')
        ?.textContent,
    ).toBe("Finances");
    expect(
      root.querySelector(
        '.pro-workspace-sidebar a[href="/professional/connections"]',
      ),
    ).not.toBeNull();
  });
});
