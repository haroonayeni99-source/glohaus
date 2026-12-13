import { chromium, webkit, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";

const origin = process.env.GLOHAUS_BRANDING_URL || "http://127.0.0.1:3010";
const results = [];
const server = process.env.GLOHAUS_BRANDING_URL ? null : spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3010"], { stdio: "ignore", env: { ...process.env, DATABASE_URL: "", NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" } });
try {
if (server) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try { if ((await fetch(origin)).ok) break; } catch {}
    if (attempt === 119) throw new Error("Branding test server did not start");
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
await mkdir("reports", { recursive: true });
for (const [engine, launcher] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await launcher.launch(engine === "chromium" && process.env.GLOHAUS_TEST_BROWSER
    ? { executablePath: process.env.GLOHAUS_TEST_BROWSER, args: ["--no-sandbox"] }
    : {});
  try {
    for (const width of [320, 390, 768, 1440]) for (const theme of ["light", "night"]) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, isMobile: width < 500, hasTouch: width < 500 });
      await context.addInitScript((value) => localStorage.setItem("glohaus-theme", value), theme);
      const page = await context.newPage();
      for (const path of ["/", "/privacy", "/terms"]) {
        console.log(JSON.stringify({ engine, width, theme, path }));
        const response = await page.goto(`${origin}${path}`);
        expect(response.status()).toBe(200);
        await expect(page.locator(".glohaus-intro .glohaus-route-loading")).toBeHidden({ timeout: 12000 });
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator("main:visible").first()).toBeVisible();
        const icon = page.locator(".brand-with-icon .glohaus-app-icon:visible").first();
        await expect(icon).toBeVisible();
        await icon.click({ trial: true });
        await expect.poll(() => icon.evaluate((element) => element.complete && element.naturalWidth === 1024)).toBe(true);
        await expect.poll(() => icon.evaluate((element) => {
          const bounds = element.closest(".brand-with-icon").getBoundingClientRect();
          return bounds.width > 0 && bounds.left >= 0 && bounds.right <= innerWidth + 1;
        })).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        if (path === "/") {
          await expect(page.locator('.glohaus-site-footer a[href="/privacy"]')).toBeVisible();
          await expect(page.locator('.glohaus-site-footer a[href="/terms"]')).toBeVisible();
        } else {
          const prominent = page.locator(".policy-hero .policy-app-icon");
          await expect(prominent).toBeVisible();
          expect((await prominent.boundingBox()).width).toBe(80);
          await expect(page.locator(".policy-hero h1")).toBeVisible();
        }
        await expect.poll(() => page.locator('head link[rel="icon"]').evaluateAll((links) => links.some((link) => link.getAttribute("href")?.startsWith("/icon.png")))).toBe(true);
        const icons = await page.locator('head link[rel="icon"]').evaluateAll((links) => links.map((link) => link.getAttribute("href")));
        expect(icons.some((href) => href.startsWith("/icon.png"))).toBe(true);
        expect(icons.some((href) => href.includes("icon.svg"))).toBe(false);
        expect(await page.locator('link[rel="apple-touch-icon"]').getAttribute("href")).toBe("/icons/glohaus-app-apple-180.png");
        for (const href of [...icons, "/icons/glohaus-app-1024.png"]) {
          expect((await context.request.get(new URL(href, origin).href)).status()).toBe(200);
        }
        const label = `${engine}-${width}-${theme}-${path === "/" ? "home" : path.slice(1)}`;
        await page.screenshot({ path: `reports/app-branding-${label}.png` });
        results.push({ engine, width, theme, path, status: "pass" });
      }
      await context.close();
    }
  } finally { await browser.close(); }
}
await writeFile("reports/app-branding-results.json", JSON.stringify(results, null, 2));
console.log(`${results.length} branding checks passed at ${origin}`);

} finally { server?.kill(); }
