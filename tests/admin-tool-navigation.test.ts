import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Account } from "@/modules/accounts/domain";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin" }));
vi.mock("@/components/persistent-navigation", () => ({ PageNavigation: ({children}: {children: React.ReactNode}) => children }));
vi.mock("@/components/account-controls", () => ({ AccountControls: () => null }));
vi.mock("@/components/branded-link", () => ({default: ({children, ...props}: React.AnchorHTMLAttributes<HTMLAnchorElement>) => React.createElement("a", props, children)}));
import { AdminNavigation } from "@/components/admin-navigation";
import { matchesAdminTool } from "@/components/admin-tool-guide";
it("exposes actual protected page links for Owner tools instead of nonexistent dashboard fragments", () => {
  const html = renderToStaticMarkup(React.createElement(AdminNavigation, {account: {roles:["owner"]} as Account}));
  for (const path of ["applications", "academy", "releases"]) expect(html).toContain(`href="/admin/${path}"`);
  expect(html).not.toContain('href="#applications"');
});
it("keeps the Owner-only tools out of the delegated admin menu", () => {
  const html = renderToStaticMarkup(React.createElement(AdminNavigation, {account: {roles:["admin"]} as Account}));
  for (const path of ["applications", "academy", "releases"]) expect(html).not.toContain(`href="/admin/${path}"`);
});
it("finds applications using the Owner's trainer and organisation vocabulary", () => {
  for (const query of ["applications", "trainer approval", "academy", "organisation", "reference"]) expect(matchesAdminTool("applications", "Applications / trainer approvals", query)).toBe(true);
  expect(matchesAdminTool("release-controls", "Feature & Release Control", "feature control")).toBe(true);
});
