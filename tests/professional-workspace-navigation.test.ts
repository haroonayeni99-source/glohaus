// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/navigation", () => ({
  usePathname: () => "/professional/business/settlements",
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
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
    expect(workspaceDestination("/account/bookings/owned-appointment")).toBe(
      "/professional/bookings",
    );
    expect(workspaceDestination("/professional/business/contacts")).toBe(
      "/professional/clients",
    );
    expect(workspaceDestination("/professional/business/settlements")).toBe(
      "/professional/business/finance",
    );
    expect(workspaceDestination("/professional/business/controls")).toBe(
      "/professional/bookings",
    );
    expect(workspaceDestination("/professional/clients/owned-client")).toBe(
      "/professional/clients",
    );
    expect(workspaceDestination("/professional/orders")).toBe(
      "/professional/services",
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
        '.pro-workspace-sidebar a[href="/professional/settings"]',
      ),
    ).not.toBeNull();
  });
});

import { professionalSections } from "@/modules/professional-business/navigation";
it("keeps gated business links out of ordinary navigation and preserves eight sections", () => {
  const sections = professionalSections(false);
  expect(sections.map((s) => s.label)).toEqual([
    "Home",
    "Bookings",
    "Clients",
    "Services",
    "Portfolio",
    "Finances",
    "Analytics",
    "Settings",
  ]);
  expect(JSON.stringify(sections)).not.toContain("/professional/business");
  expect(JSON.stringify(sections)).toContain("/professional/seller-hub");
  expect(JSON.stringify(sections)).toContain("/professional/live");
  expect(JSON.stringify(sections)).toContain(
    "/professional/performance#referrals",
  );
});

import { ProfessionalDashboard } from "@/components/professional-dashboard";
import type { Account } from "@/modules/accounts/domain";
import type { ProfessionalDashboard as DashboardData } from "@/modules/dashboard/repository";
const dailyAccount = {
  displayName: "Fictional Studio",
  professionalId: "11111111-1111-4111-8111-111111111111",
} as Account;
function dailyData(status = "verified") {
  return {
    profile: { publicationStatus: "published" },
    stats: { newBookings: 0, unreadMessages: 0, openOrders: 0 },
    today: [],
    todayTotal: 0,
    wallet: null,
    access: { status, starterBookingsRemaining: 0 },
  } as unknown as DashboardData;
}
it("keeps the returning verified professional homepage focused on today's work", () => {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    React.createElement(ProfessionalDashboard, {
      account: dailyAccount,
      data: dailyData(),
      setup: {
        specialities: true,
        profile: true,
        services: true,
        availability: true,
        portfolio: true,
        published: true,
      },
    }),
  );
  expect(root.querySelector('[aria-label="Verification required"]')).toBeNull();
  expect(root.querySelector('[aria-label="Setup action"]')).toBeNull();
  expect(root.textContent).toContain("Today’s appointments");
  expect(root.textContent).not.toContain("Unlock LIVE");
  expect(root.textContent).not.toContain("Your referral code");
});
it("keeps genuine restrictions and unread-message actions visible", () => {
  const root = document.createElement("div"),
    data = dailyData("restricted");
  data.stats.unreadMessages = 3;
  root.innerHTML = renderToStaticMarkup(
    React.createElement(ProfessionalDashboard, { account: dailyAccount, data }),
  );
  expect(
    root.querySelector('[aria-label="Verification required"]')?.textContent,
  ).toContain("Account action required");
  expect(root.textContent).toContain("3 unread messages");
});

import { WorkspaceSwitcher } from "@/components/professional-analytics/workspace-switcher";
import { AnalyticsView } from "@/components/professional-analytics/analytics-view";
import { analyticsFixture } from "./fixtures/professional-analytics-data";
it("distinguishes the five experiences without merging service bookings and product purchases", () => {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    React.createElement(WorkspaceSwitcher, { profileHref: "/p/own-studio" }),
  );
  const links = Array.from(
    root.querySelectorAll('nav[aria-label="Switch GLOHAUS experience"] a'),
  );
  expect(
    links
      .slice(0, 5)
      .map((a) => [
        a.firstElementChild?.nextElementSibling?.firstChild?.textContent?.trim(),
        a.getAttribute("href"),
      ]),
  ).toEqual([
    ["Website Home", "/"],
    ["Discover Professionals", "/explore"],
    ["Marketplace", "/shop"],
    ["Professional Hub", "/professional"],
    ["My Public Profile", "/p/own-studio"],
  ]);
});
it("keeps owner preview controls and CSV on restricted preview endpoints, without gated financial actions", () => {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    React.createElement(AnalyticsView, {
      data: analyticsFixture(),
      ownerPreview: true,
    }),
  );
  expect(root.textContent).toContain("Owner preview");
  expect(
    root.querySelector('a[href^="/api/v1/professional/analytics-preview?"]'),
  ).not.toBeNull();
  expect(root.querySelector('a[href^="/professional/business"]')).toBeNull();
  expect(
    root.querySelector('a[href^="/api/v1/professional/business"]'),
  ).toBeNull();
  expect(root.querySelector('button[aria-pressed="true"]')?.textContent).toBe(
    "Graph",
  );
});
