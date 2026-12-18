// Component Suspense and geometry regression; no authenticated/manual/provider testing.
import { chromium, expect } from "@playwright/test";
import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
await mkdir("reports/loading-transitions", { recursive: true });
await build({
  entryPoints: ["tests/fixtures/loading-transitions.tsx"],
  outfile: "reports/loading-transitions/fixture.js",
  bundle: true,
  platform: "browser",
  jsx: "automatic",
  define: { "process.env": "{}" },
  alias: {
    "@": resolve("src"),
    "next/navigation": resolve("tests/fixtures/next-navigation.ts"),
    "next/link": resolve("tests/fixtures/next-link.tsx"),
    "next/image": resolve("tests/fixtures/next-image.tsx"),
    "@/lib/supabase/client": resolve("tests/fixtures/ui-audit/data.ts"),
  },
  loader: { ".css": "empty" },
});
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
      "src/components/professional-workspace.css",
      "src/components/app-icon.css",
      "src/app/theme-controls.css",
      "src/components/loading-dots.css",
    ].map((p) => readFile(p, "utf8")),
  )
).join("\n");
const server = createServer(async (req, res) => {
  if (req.url === "/fixture-ready") {
    setTimeout(() => res.end("ready"), 650);
    return;
  } // Controlled test server only; no production delay.
  const assetPath = req.url.split("?")[0];
  if (
    /^\/(images|icons)\/[a-zA-Z0-9_./-]+\.(png|webp|svg)$/.test(assetPath) &&
    !assetPath.includes("..")
  ) {
    res.setHeader(
      "Content-Type",
      assetPath.endsWith(".svg")
        ? "image/svg+xml"
        : assetPath.endsWith(".webp")
          ? "image/webp"
          : "image/png",
    );
    res.end(await readFile("public" + assetPath));
    return;
  }
  if (req.url === "/fixture.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(await readFile("reports/loading-transitions/fixture.js"));
    return;
  }
  if (req.url.startsWith("/api/")) {
    res.setHeader("Content-Type", "application/json");
    res.end('{"notifications":[],"unreadCount":0}');
    return;
  }
  res.setHeader("Content-Type", "text/html");
  res.end(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`,
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({
  executablePath: process.env.GLOHAUS_TEST_BROWSER || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const checks = [];
try {
  for (const [device, width] of [
    ["desktop", 1440],
    ["mobile", 390],
  ])
    for (const theme of ["light", "night"]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        recordVideo: {
          dir: "reports/loading-transitions",
          size: { width, height: 900 },
        },
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(
        `http://127.0.0.1:${server.address().port}/?theme=${theme}`,
      );
      await expect(
        page.getByRole("heading", { name: "Clients", exact: true }),
      ).toBeVisible();
      await page.evaluate(() => {
        window.__navigation = document.querySelector(".pro-header");
      });
      for (const area of ["Services", "Wallet", "Clients"]) {
        await page.getByRole("button", { name: area, exact: true }).click();
        await expect(
          page.locator("[data-glohaus-route-pending]"),
        ).toBeVisible();
        await expect(page.locator(".pro-header")).toBeVisible();
        expect(await page.locator(".pro-header").count()).toBe(1);
        expect(
          await page.evaluate(
            () => window.__navigation === document.querySelector(".pro-header"),
          ),
        ).toBe(true);
        expect(
          await page.evaluate(
            () =>
              [...document.querySelectorAll("[data-completed-content]")].filter(
                (x) =>
                  x.getBoundingClientRect().height &&
                  getComputedStyle(x).display !== "none",
              ).length,
          ),
        ).toBe(0);
        const border = await page
          .locator(".gh-skeleton-item")
          .first()
          .evaluate((x) => getComputedStyle(x).borderTopWidth);
        expect(border).toBe("0px");
        await expect
          .poll(() =>
            page
              .locator(".gh-skeleton")
              .evaluate((x) => Number(getComputedStyle(x).opacity)),
          )
          .toBeGreaterThan(0.8);
        await page.screenshot({
          path: `reports/loading-transitions/${device}-${theme}-${area.toLowerCase()}-pending.png`,
        });
        await expect(
          page.getByRole("heading", { name: area, exact: true }),
        ).toBeVisible();
        await expect(page.locator("[data-glohaus-route-pending]")).toHaveCount(
          0,
        );
        expect(await page.locator(".pro-header").count()).toBe(1);
      }
      expect(errors).toEqual([]);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.getByRole("button", { name: "Services", exact: true }).click();
      await expect(page.locator(".gh-skeleton")).toBeVisible();
      expect(
        await page
          .locator(".gh-skeleton")
          .evaluate((x) => getComputedStyle(x).animationName),
      ).toBe("none");
      await expect(
        page.getByRole("heading", { name: "Services", exact: true }),
      ).toBeVisible();
      const video = page.video();
      await context.close();
      await video.saveAs(
        `reports/loading-transitions/${device}-${theme}-corrected.webm`,
      );
      checks.push({
        device,
        theme,
        navigationPreserved: true,
        duplicateNavigation: false,
        completedContentOverlapped: false,
        bordersRemoved: true,
        reducedMotion: true,
      });
    }
  await writeFile(
    "reports/loading-transitions/checks.json",
    JSON.stringify(
      {
        method:
          "Controlled component Suspense regression, not authenticated production acceptance. Test endpoint latency only; not a performance benchmark.",
        checks,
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
