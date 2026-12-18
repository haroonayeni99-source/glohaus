// Public unauthenticated production-build checks. No real accounts, provider tests or payments.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
const paths = [
  "privacy",
  "terms",
  "legal",
  "customer-terms",
  "professional-terms",
  "marketplace-terms",
  "refunds",
  "payments-policy",
  "community-standards",
  "complaints",
  "data-rights",
  "data-processing",
  "cookies",
  "integrations-privacy",
];
const base = "http://localhost:3117";
await mkdir("reports/legal", { recursive: true });
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "-p",
    "3117",
  ],
  {
    stdio: "ignore",
    env: { ...process.env, LEGAL_ACCEPTANCE_ENABLED: "false" },
  },
);
let browser;
const results = [];
try {
  const deadline = Date.now() + 60000;
  while (true) {
    try {
      await fetch(base + "/privacy");
      break;
    } catch {
      if (Date.now() > deadline) throw Error("Production server did not start");
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  browser = await chromium.launch({
    executablePath: process.env.GLOHAUS_TEST_BROWSER || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const path of paths) {
    const response = await page.goto(`${base}/${path}`);
    expect(response.status()).toBe(200);
    await page.locator(".glohaus-intro").waitFor({ state: "detached" });
    await expect(page.locator("main#main h1")).toHaveCount(1);
    await expect(
      page
        .getByRole("link", { name: "Legal & Privacy Centre", exact: true })
        .first(),
    ).toBeVisible();
    const links = await page
      .locator(".policy-links a")
      .evaluateAll((xs) => xs.map((x) => x.getAttribute("href")));
    for (const link of new Set(links)) {
      const r = await context.request.get(base + link);
      expect(r.status(), link).toBe(200);
    }
    if (path === "privacy") {
      const operator = page.locator("#operator");
      await expect(operator).toContainText("Haroon Ayeni");
      await expect(operator).toContainText("GLOHAUS");
      await expect(page.locator("#tiktok")).toContainText(
        "awaiting production approval",
      );
      expect(await page.locator("main#main").innerText()).not.toMatch(
        /Blackthorne|Cator Street|SE15 6PD|GLOHAUS Ltd/,
      );
    }
    const summary = page.locator(".legal-contents summary");
    if (await summary.count()) {
      await summary.focus();
      await page.keyboard.press("Enter");
      await page.locator(".legal-contents a").first().click();
      const hash = new URL(page.url()).hash;
      expect(await page.locator(hash).count()).toBe(1);
    }
    results.push({
      path: `/${path}`,
      status: 200,
      public: true,
      contentsKeyboard: true,
      policyLinks: true,
    });
  }
  for (const width of [390, 1440])
    for (const theme of ["light", "night"])
      for (const route of ["privacy", "legal", "customer-terms"]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.goto(`${base}/${route}`);
        await page.evaluate((t) => {
          localStorage.setItem("glohaus-theme", t);
          document.documentElement.dataset.theme = t;
          window.dispatchEvent(new Event("glohaus-theme-change"));
        }, theme);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.locator(".glohaus-intro").waitFor({ state: "detached" });
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 2,
          ),
        ).toBe(true);
        await page.screenshot({
          path: `reports/legal/${route}-${width}-${theme}.png`,
          fullPage: true,
        });
      }
  // Next may stream the surrounding shell with HTTP 200 before notFound resolves.
  // Verify the actual access state and the write gate, rather than inferring access from status alone.
  await page.goto(base + "/account/legal");
  await expect(
    page.getByRole("heading", { name: "This page isn’t here.", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Record acceptance", exact: true }),
  ).toHaveCount(0);
  const acceptanceWrite = await context.request.post(
    base + "/api/v1/account/legal-acceptance",
    {
      headers: { origin: base },
      data: { document: "terms", version: "2026-12-18", accepted: true },
    },
  );
  expect(acceptanceWrite.status()).toBe(503);
  expect((await acceptanceWrite.json()).error.code).toBe("UNAVAILABLE");
  await writeFile(
    "reports/legal/public-url-checks.json",
    JSON.stringify(
      {
        method:
          "Automated public production-build regression; not authenticated acceptance or legal certification",
        results,
        acceptancePageClosed: true,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(results));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
