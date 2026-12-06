// Fictional Connections fixture: checks help controls, never real account access.
import { chromium, webkit, expect } from "@playwright/test";
process.env.GLOHAUS_UI_AUDIT_ENTRY = "tests/fixtures/business-tools-entry.tsx";
const { server } = await import("./ui-audit.mjs");
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await (engine === "webkit" ? webkit : chromium).launch(engine === "chromium" ? { executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined, args: ["--no-sandbox"] } : {});
    try {
      for (const width of [390, 1440]) for (const theme of ["light", "night"]) {
        const page = await browser.newPage({ viewport: { width, height: 844 } });
        const errors = [], requests = [];
        page.on("pageerror", error => errors.push(error.message));
        page.on("request", request => { if (request.method() !== "GET" || request.url().includes("/api/")) requests.push(request.url()); });
        await page.goto(`http://127.0.0.1:3004/?theme=${theme}`);
        await page.addStyleTag({ path: "src/components/business-tools.css" });
        await page.addStyleTag({ path: "src/components/integration-guide.css" });
        for (const name of ["Apple Calendar", "Google Calendar", "Outlook Calendar", "Instagram", "TikTok", "Facebook"]) {
          const toggle = page.getByRole("button", { name: `How to connect ${name}`, exact: true });
          const panel = page.getByRole("region", { name: `${name} connection guide`, exact: true });
          await expect(toggle).toHaveAttribute("type", "button");
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
          await toggle.focus();
          await page.keyboard.press("Enter");
          await expect(panel).toBeVisible();
          await expect(panel).toContainText("Not available for this profile yet");
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          await page.screenshot({ path: `reports/integration-guides-${engine}-${width}-${theme}-${name.replaceAll(" ", "-")}.png`, fullPage: true });
          await toggle.focus();
          await page.keyboard.press("Space");
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
          await expect(toggle).toBeFocused();
          await expect(panel).not.toBeVisible();
        }
        await expect(page.getByRole("button", { name: "Connect Facebook — coming later", exact: true })).toBeDisabled();
        await expect(page.getByRole("button", { name: "Create / replace private subscription link", exact: true })).toHaveCount(0);
        expect(requests).toEqual([]);
        expect(errors).toEqual([]);
        console.log(JSON.stringify({ engine, width, theme, keyboard: true, noOverflow: true, noAccessRequests: true, gatesPreserved: true }));
        await page.close();
      }
    } finally { await browser.close(); }
  }
} finally { await new Promise(resolve => server.close(resolve)); }
