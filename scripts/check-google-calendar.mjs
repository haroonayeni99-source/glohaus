// Real components with fictional Google and Outlook calendars and intercepted API calls. This is UI evidence, not live Google acceptance.
import { chromium, webkit, expect } from "@playwright/test";
process.env.GLOHAUS_UI_AUDIT_ENTRY = "tests/fixtures/google-calendar-entry.tsx";
const { server } = await import("./ui-audit.mjs");
try {
  for (const [engine, implementation] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await implementation.launch(engine === "chromium" ? { args: ["--no-sandbox"], executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined } : {});
    try {
      for (const provider of ["Google","Outlook"]) for (const width of [320, 390, 768, 1440]) for (const theme of ["light", "night"]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        const errors = [], writes = [];
        page.on("pageerror", e => errors.push(e.message));
        let fail = true, chosen = false;
        await page.route(`**/api/v1/professional/connections/${provider.toLowerCase()}/calendars**`, async route => {
          if (fail) return route.fulfill({ status: 503, json: { error: { code: "UNAVAILABLE" } } });
          if (route.request().method() === "POST") { writes.push(route.request().postDataJSON()); chosen = true; return route.fulfill({ json: { saved: true, synced: 1, failed: 0 } }); }
          return route.fulfill({ json: { calendars: [{ id: "fictional-calendar", summary: "Work calendar", timeZone: "Europe/London" },{ id:"personal", summary:"Personal", timeZone:"UTC", availabilityOnly:true }], availabilityIds: writes.at(-1)?.availabilityIds, selected: chosen ? "fictional-calendar" : null } });
        });
        await page.goto(`http://127.0.0.1:3004/?theme=${theme}&provider=${provider}`);
        await page.addStyleTag({ path: "src/components/business-tools.css" });
        await page.addStyleTag({ path: "src/components/integration-guide.css" });
        await page.getByRole("button", { name: `Choose or view ${provider} calendar` }).click();
        await expect(page.getByRole("status")).toContainText("Could not load calendars");
        fail = false;
        await page.getByRole("button", { name: `Choose or view ${provider} calendar` }).click();
        const select = page.getByRole("combobox", { name: `${provider} calendar to synchronise` });
        await expect(page.getByRole("button", { name: "Use this calendar" })).toBeDisabled();
        await select.selectOption("fictional-calendar");
        await page.getByRole("button", { name: "Use this calendar" }).click();
        await expect(select).toBeDisabled();
        expect(writes).toEqual([{ id: "11111111-1111-4111-8111-111111111111", calendarId: "fictional-calendar" }]);
        await expect(select.getByRole("option", { name: /Personal/ })).toHaveCount(0);
        const extra = page.getByRole("checkbox", { name:"Personal" });
        await extra.check();
        await page.getByRole("button", { name:"Save availability calendars" }).click();
        await expect(page.getByRole("button", { name:"Save availability calendars" })).toHaveCount(0);
        expect(writes.at(-1).availabilityIds).toEqual(["personal"]);
        await page.getByRole("button", { name: `Choose or view ${provider} calendar` }).click();
        await expect(extra).toBeChecked();
        await extra.uncheck();
        await page.getByRole("button", { name:"Save availability calendars" }).click();
        await expect(page.getByRole("button", { name:"Save availability calendars" })).toHaveCount(0);
        expect(writes.at(-1).availabilityIds).toEqual([]);
        await page.getByRole("button", { name: `How to connect ${provider} Calendar`, exact: true }).click();
        await expect(page.getByRole("region", { name: `${provider} Calendar connection guide`, exact: true })).toContainText(`Choose or view ${provider} calendar`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(errors).toEqual([]);
        await page.screenshot({ path: `reports/${provider.toLowerCase()}-calendar-${engine}-${width}-${theme}.png`, fullPage: true });
        console.log(JSON.stringify({ provider,engine, width, theme, selection: true, retry: true, immutableTarget: true, tutorial: true, noOverflow: true }));
        await page.close();
      }
    } finally { await browser.close(); }
  }
} finally { await new Promise(resolve => server.close(resolve)); }
