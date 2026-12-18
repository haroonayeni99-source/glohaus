// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PageLoading } from "@/components/page-loading";
import { readFileSync, existsSync } from "node:fs";
vi.mock("next/navigation", () => ({
  usePathname: () => "/shop",
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
it("renders a centred content loader and usable navigation without replaying branding", () => {
  for (const area of [
    "home",
    "discover",
    "shop",
    "profile",
    "account",
    "service",
  ] as const) {
    const html = renderToStaticMarkup(
      React.createElement(PageLoading, { area }),
    );
    expect(html).toContain("data-glohaus-route-pending");
    expect(html).toContain("glohaus-page-pending--dots");
    expect(html).toContain("glohaus-page-pending-centre");
    expect(html).not.toContain("glohaus-page-placeholder");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-label="Mobile navigation"');
    expect(html).toContain('href="/shop"');
    expect(html).not.toContain("glohaus-route-loading");
    expect(html).not.toContain("glohaus-intro");
  }
});
it("uses content boundaries while preserving complete screens for distinct marketplace chrome", () => {
  for (const path of ["p/[slug]", "p/[slug]/services/[id]"])
    expect(readFileSync(`src/app/${path}/loading.tsx`, "utf8")).toContain(
      "PageLoading",
    );
  expect(readFileSync("src/app/account/profile/loading.tsx", "utf8")).toContain(
    "LoadingSkeleton",
  );
  // No root fallback may replace a complete Home/Discover/Shop screen on navigation.
  for (const path of [
    "src/app/loading.tsx",
    "src/app/discover/loading.tsx",
    "src/app/shop/loading.tsx",
    "src/app/account/loading.tsx",
    "src/app/account/bookings/loading.tsx",
  ])
    expect(existsSync(path)).toBe(false);
  const layout = readFileSync("src/app/professional/layout.tsx", "utf8");
  expect(layout.indexOf("<ProfessionalNavigation")).toBeLessThan(
    layout.indexOf("<NavigationContent>"),
  );
});
it("streams the document shell outside slow identity and label lookups", () => {
  const source = readFileSync("src/app/layout.tsx", "utf8");
  expect(source).toContain("<Suspense fallback={<PageLoading />}");
  expect(source).toContain("<PlatformContent>{children}</PlatformContent>");
  const root = source.slice(
    source.indexOf("export default async function RootLayout"),
  );
  expect(root).not.toContain("publicLabels()");
  expect(root).not.toContain("publicViewerSignedIn()");
  expect(root).toContain("<EngagementPreferences />");
});
