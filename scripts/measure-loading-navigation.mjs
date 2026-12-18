// Real local production builds, public unauthenticated routes; no provider or account testing.
import { spawn } from "node:child_process";
import { writeFile, mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
const before = process.env.GLOHAUS_BEFORE_DIR;
if (!before) throw Error("GLOHAUS_BEFORE_DIR required");
const browser = await chromium.launch({
  executablePath: process.env.GLOHAUS_TEST_BROWSER || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const results = {
  method:
    "Public /about → /privacy → /terms client navigation on local production builds, same runner, no database/provider credentials. Five warm cycles per viewport; includes click, committed URL and visible destination content with no route fallback. Not authenticated or production latency acceptance.",
  samples: [],
};
try {
  for (const [version, cwd, port] of [
    ["before", before, 3104],
    ["after", process.cwd(), 3105],
  ]) {
    const server = spawn(
      process.execPath,
      [
        process.cwd() + "/node_modules/next/dist/bin/next",
        "start",
        "-p",
        String(port),
        "--hostname",
        "127.0.0.1",
      ],
      {
        cwd,
        stdio: "ignore",
        env: {
          ...process.env,
          DATABASE_URL: "",
          NEXT_PUBLIC_SUPABASE_URL: "",
          NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
        },
      },
    );
    try {
      await new Promise((resolve, reject) => {
        const deadline = Date.now() + 60000;
        async function ready() {
          try {
            await fetch(`http://127.0.0.1:${port}/about`);
            resolve();
          } catch {
            if (Date.now() > deadline) reject(Error("server start failed"));
            else setTimeout(ready, 100);
          }
        }
        ready();
      });
      for (const [device, width] of [
        ["desktop", 1440],
        ["mobile", 390],
      ]) {
        const context = await browser.newContext({
          recordVideo: { dir: "reports/loading", size: { width, height: 900 } },
          viewport: { width, height: 900 },
        });
        const page = await context.newPage();
        await page.goto(`http://127.0.0.1:${port}/about`);
        await page.locator(".glohaus-intro").waitFor({ state: "detached" });
        await page.evaluate(() => {
          window.__publicHeader = document.querySelector(".glohaus-header");
        });
        for (let i = 0; i < 5; i++)
          for (const path of ["/privacy", "/terms", "/about"]) {
            const start = performance.now();
            await page.locator(`a[href="${path}"]:visible`).last().click();
            await page.waitForURL(`**${path}`);
            const heading = {
              "/privacy": "Privacy Policy",
              "/terms": "Terms of Use",
              "/about": "Beauty, community and independent professionals.",
            }[path];
            await page
              .getByRole("heading", { level: 1, name: heading, exact: true })
              .waitFor();
            await page
              .locator("[data-glohaus-route-pending]")
              .first()
              .waitFor({ state: "detached" });
            if (
              version === "after" &&
              !(await page.evaluate(
                () =>
                  window.__publicHeader ===
                  document.querySelector(".glohaus-header"),
              ))
            )
              throw Error("Public header remounted during content navigation");
            results.samples.push({
              version,
              device,
              path,
              ms: Math.round((performance.now() - start) * 10) / 10,
            });
          }
        const video = page.video();
        await context.close();
        await video.saveAs(
          `reports/loading/${version}-${device}-navigation.webm`,
        );
      }
    } finally {
      server.kill("SIGTERM");
    }
  }
} finally {
  await browser.close();
}
results.summary = [];
for (const version of ["before", "after"])
  for (const device of ["desktop", "mobile"]) {
    const values = results.samples
      .filter((s) => s.version === version && s.device === device)
      .map((s) => s.ms)
      .sort((a, b) => a - b);
    results.summary.push({
      version,
      device,
      n: values.length,
      medianMs: values[Math.floor(values.length / 2)],
      p95Ms: values[Math.ceil(values.length * 0.95) - 1],
    });
  }
await mkdir("reports/loading", { recursive: true });
await writeFile(
  "reports/loading/navigation-measurements.json",
  JSON.stringify(results, null, 2),
);
console.log(JSON.stringify(results.summary));
