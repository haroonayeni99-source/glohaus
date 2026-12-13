// Real components with fictional calendars and intercepted API calls. This is UI evidence, not live Google acceptance.
import { chromium, webkit, expect } from "@playwright/test";
process.env.GLOHAUS_UI_AUDIT_ENTRY = "tests/fixtures/google-calendar-entry.tsx";
const { server } = await import("./ui-audit.mjs");
try {
  for (const [engine, implementation] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await implementation.launch(engine === "chromium" ? { args: ["--no-sandbox"], executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined } : {});
    try {
      for (const width of [320, 390, 768, 1440]) for (const theme of ["light", "night"]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        const errors = [], writes = [];
        page.on("pageerror", e => errors.push(e.message));
        let fail = true, chosen = false;
        await page.route("**/api/v1/professional/connections/google/calendars**", async route => {
          if (fail) return route.fulfill({ status: 503, json: { error: { code: "UNAVAILABLE" } } });
          if (route.request().method() === "POST") { writes.push(route.request().postDataJSON()); chosen = true; return route.fulfill({ json: { saved: true, synced: 1, failed: 0 } }); }
          return route.fulfill({ json: { calendars: [{ id: "fictional-calendar", summary: "Work calendar", timeZone: "Europe/London" }], selected: chosen ? "fictional-calendar" : null } });
        });
        await page.goto(`http://127.0.0.1:3004/?theme=${theme}`);
        await page.addStyleTag({ path: "src/components/business-tools.css" });
        await page.addStyleTag({ path: "src/components/integration-guide.css" });
        await page.getByRole("button", { name: "Choose or view Google calendar" }).click();
        await expect(page.getByRole("status")).toContainText("Could not load calendars");
        fail = false;
        await page.getByRole("button", { name: "Choose or view Google calendar" }).click();
        const select = page.getByRole("combobox", { name: "Google calendar to synchronise" });
        await expect(page.getByRole("button", { name: "Use this calendar" })).toBeDisabled();
        await select.selectOption("fictional-calendar");
        await page.getByRole("button", { name: "Use this calendar" }).click();
        await expect(select).toBeDisabled();
        expect(writes).toEqual([{ id: "11111111-1111-4111-8111-111111111111", calendarId: "fictional-calendar" }]);
        await page.getByRole("button", { name: "How to connect Google Calendar", exact: true }).click();
        await expect(page.getByRole("region", { name: "Google Calendar connection guide", exact: true })).toContainText("Choose or view Google calendar");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(errors).toEqual([]);
        await page.screenshot({ path: `reports/google-calendar-${engine}-${width}-${theme}.png`, fullPage: true });
        console.log(JSON.stringify({ engine, width, theme, selection: true, retry: true, immutableTarget: true, tutorial: true, noOverflow: true }));
        await page.close();
      }
    } finally { await browser.close(); }
  }
} finally { await new Promise(resolve => server.close(resolve)); }
