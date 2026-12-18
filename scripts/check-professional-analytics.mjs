// Automated design preview/regression. No real accounts, provider calls or public gate activation.
import { chromium, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { build } from "esbuild";
import { resolve } from "node:path";
await mkdir("reports/analytics", { recursive: true });
const result = await build({
  entryPoints: ["tests/fixtures/professional-analytics-entry.tsx"],
  outfile: "reports/analytics/preview.js",
  bundle: true,
  platform: "browser",
  jsx: "automatic",
  metafile: true,
  define: { "process.env": "{}" },
  alias: {
    "@": resolve("src"),
    "next/link": resolve("tests/fixtures/next-link.tsx"),
    "next/navigation": resolve("tests/fixtures/next-navigation.ts"),
    "next/image": resolve("tests/fixtures/next-image.tsx"),
    "next/form": resolve("tests/fixtures/next-form.tsx"),
    "@/lib/supabase/client": resolve("tests/fixtures/ui-audit/data.ts"),
  },
  loader: { ".css": "empty" },
});
await build({
  entryPoints: ["tests/fixtures/analytics-legacy-render.tsx"],
  outfile: "reports/analytics/legacy.cjs",
  bundle: true,
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  packages: "external",
  define: { "process.env.PROFESSIONAL_BUSINESS_SUITE_ENABLED": '"true"' },
  alias: {
    "@": resolve("src"),
    "@/lib/page-access": resolve("tests/fixtures/analytics-legacy-data.ts"),
    "@/lib/db": resolve("tests/fixtures/analytics-legacy-data.ts"),
    "@/modules/professional-business/reports": resolve(
      "tests/fixtures/analytics-legacy-data.ts",
    ),
    "next/link": resolve("tests/fixtures/next-link.tsx"),
  },
  loader: { ".css": "empty" },
});
const { render } = await import(resolve("reports/analytics/legacy.cjs"));
const legacyHtml = await render();
const css = (
  await Promise.all(
    [
      "src/app/globals.css",
      "src/app/ui-upgrades.css",
      "src/app/theme-compat.css",
      "src/app/customer-polish.css",
      "src/app/site-improvements.css",
      "src/app/design-system.css",
      "src/app/visual-refinement.css",
      "src/components/professional-profile.css",
      "src/components/professional-policies.css",
      "src/components/taxonomy.css",
      "src/components/viewport-video.css",
      "src/components/app-icon.css",
      "src/components/professional-workspace.css",
      "src/app/theme-controls.css",
      "src/components/professional-analytics/analytics.css",
      "src/components/loading-dots.css",
    ].map((p) => readFile(p, "utf8")),
  )
).join("\n");
const server = createServer(async (req, res) => {
  if (req.url === "/preview.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(await readFile("reports/analytics/preview.js"));
    return;
  }
  const path = req.url.split("?")[0];
  if (
    /^\/(images|icons|profile-examples)\/[a-zA-Z0-9_./-]+\.(svg|png|jpg|webp)$/.test(
      path,
    ) &&
    !path.includes("..")
  ) {
    try {
      res.setHeader(
        "Content-Type",
        path.endsWith("svg")
          ? "image/svg+xml"
          : path.endsWith("webp")
            ? "image/webp"
            : path.endsWith("jpg")
              ? "image/jpeg"
              : "image/png",
      );
      res.end(await readFile("public" + path));
    } catch {
      res.writeHead(404).end();
    }
    return;
  }
  if (path.startsWith("/api/")) {
    res.setHeader("Content-Type", "application/json");
    res.end(
      path === "/api/v1/me"
        ? '{"account":{"roles":["professional"]}}'
        : '{"notifications":[],"unreadCount":0}',
    );
    return;
  }
  if (path === "/legacy") {
    res.setHeader("Content-Type", "text/html");
    res.end(
      `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div class="pro-app"><p style="padding:12px">Before · actual previous report component · synthetic example data</p>${legacyHtml}</div></body></html>`,
    );
    return;
  }
  res.setHeader("Content-Type", "text/html");
  res.end(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/preview.js"></script></body></html>`,
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({
  executablePath: process.env.GLOHAUS_TEST_BROWSER || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const checks = [];
try {
  for (const width of [320, 390, 768, 1440])
    for (const theme of ["light", "night"]) {
      const context = await browser.newContext({
        viewport: { width, height: 1000 },
        recordVideo: {
          dir: "reports/analytics",
          size: { width, height: 1000 },
        },
      });
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:${server.address().port}/legacy`);
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      await page.screenshot({
        path: `reports/analytics/before-analytics-${width}-${theme}.png`,
        fullPage: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("https://images.unsplash.com/**", (route) =>
        route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#d8b5aa"/></svg>',
        }),
      );
      await page.goto(
        `http://127.0.0.1:${server.address().port}/?theme=${theme}`,
      );
      await expect(
        page.getByRole("heading", { name: "Analytics", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Graph", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await page.screenshot({
        path: `reports/analytics/proposed-${width}-${theme}.png`,
        fullPage: true,
      });
      await page.getByLabel("Metric", { exact: true }).selectOption("earnings");
      const chart = page.getByRole("group", { name: /interactive chart/ });
      await chart.focus();
      const previous = await page.locator(".gh-chart-value").textContent();
      await page.keyboard.press("ArrowRight");
      expect(await page.locator(".gh-chart-value").textContent()).not.toBe(
        previous,
      );
      await page.getByRole("button", { name: "Table", exact: true }).click();
      await expect(
        page.locator(".gh-analytics-table-wrap").first(),
      ).toBeVisible();
      for (const grain of ["weekly", "monthly", "yearly", "daily"])
        await page.getByLabel("Group by").selectOption(grain);
      await page.getByRole("button", { name: "Graph", exact: true }).click();
      await page.getByLabel("Switch workspace: Professional Hub").click();
      await expect(
        page.getByRole("navigation", { name: "Switch GLOHAUS experience" }),
      ).toBeVisible();
      for (const [name, href] of [
        ["Website Home", "/"],
        ["Discover Professionals", "/explore"],
        ["Marketplace", "/shop"],
        ["Professional Hub", "/professional"],
        ["My Public Profile", "/p/fixture-studio"],
      ]) {
        await expect(
          page
            .getByRole("navigation", { name: "Switch GLOHAUS experience" })
            .getByRole("link", { name, exact: false }),
        ).toHaveAttribute("href", href);
      }
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("navigation", { name: "Switch GLOHAUS experience" }),
      ).not.toBeVisible();
      await page.getByLabel("Switch workspace: Professional Hub").click();
      await page
        .getByRole("navigation", { name: "Switch GLOHAUS experience" })
        .getByRole("link", { name: "My Public Profile", exact: false })
        .click();
      await expect(page.locator(".professional-public")).toBeVisible();
      await page.screenshot({
        path: `reports/analytics/unchanged-profile-${width}-${theme}.png`,
        fullPage: true,
      });
      await page.locator('a[href="/professional"]:visible').first().click();
      await expect(
        page.getByRole("heading", { name: "Analytics", exact: true }),
      ).toBeVisible();
      await page.getByLabel("Switch workspace: Professional Hub").click();
      await page
        .getByRole("navigation", { name: "Switch GLOHAUS experience" })
        .getByRole("link", { name: "Website Home", exact: false })
        .click();
      await expect(
        page.locator(
          width < 1024 ? ".mobile-customer-home" : ".desktop-customer-home",
        ),
      ).toBeVisible();
      await page.screenshot({
        path: `reports/analytics/unchanged-marketplace-${width}-${theme}.png`,
        fullPage: true,
      });
      if (width < 1024) {
        await page.getByLabel("Website menu", { exact: true }).click();
        await page
          .getByRole("navigation", { name: "Mobile account links" })
          .getByRole("link", { name: "Professional Hub", exact: true })
          .click();
      } else await page.locator('a[href="/professional"]:visible').first().click();
      await expect(
        page.getByRole("heading", { name: "Analytics", exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 2,
        ),
      ).toBe(true);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator(".gh-chart")).toHaveAttribute("tabindex", "0");
      expect(await page.locator(".pro-header").count()).toBe(1);
      const focusSummary = page.getByLabel(
        "Switch workspace: Professional Hub",
      );
      await focusSummary.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("navigation", { name: "Switch GLOHAUS experience" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(focusSummary).toBeFocused();
      expect(errors).toEqual([]);
      const video = page.video();
      await context.close();
      await video.saveAs(
        `reports/analytics/transitions-${width}-${theme}.webm`,
      );
      checks.push({
        width,
        theme,
        chartKeyboard: true,
        table: true,
        grains: true,
        switcherKeyboard: true,
        threeExperiences: true,
        noPageOverflow: true,
        errors,
      });
    }
  await writeFile(
    "reports/analytics/checks.json",
    JSON.stringify(
      {
        method: "Synthetic automatic preview, not authenticated acceptance",
        checks,
        previewBundleBytes:
          result.metafile.outputs["reports/analytics/preview.js"].bytes,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(checks));
} finally {
  await browser.close();
  server.close();
}
