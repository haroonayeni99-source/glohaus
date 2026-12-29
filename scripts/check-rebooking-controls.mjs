// Actual control component, synthetic local fixtures and intercepted HTTP only.
import { build } from "esbuild";
import { createServer } from "node:http";
import { chromium, expect } from "@playwright/test";
const result = await build({
  stdin: {
    contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {RebookingAutomationControls} from './src/components/rebooking-automation-controls';const owner=new URLSearchParams(location.search).get('owner')==='1';createRoot(document.getElementById('root')).render(<RebookingAutomationControls owner={owner} data={owner?{enabled:false,daily_cap:25,monthly_cap:100}:{paused:true,minimum_days:28,services:[{id:'11111111-1111-4111-8111-111111111111',name:'Isolated service',minimum_days:null}]}}/>);`,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  write: false,
  format: "iife",
  jsx: "automatic",
});
const server = createServer((req, res) => {
  res.setHeader(
    "Content-Type",
    req.url.startsWith("/bundle") ? "application/javascript" : "text/html",
  );
  res.end(
    req.url.startsWith("/bundle")
      ? result.outputFiles[0].text
      : '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;margin:16px}form{display:grid;gap:12px;max-width:600px;margin-bottom:24px}label{display:grid;gap:6px}input,textarea,button{font:inherit;max-width:100%;box-sizing:border-box}body.night{background:#17121f;color:white}</style><div id="root"></div><script src="/bundle"></script>',
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  executablePath: process.env.GLOHAUS_TEST_BROWSER,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const checks = [];
try {
  for (const owner of [true, false])
    for (const width of [390, 1440])
      for (const theme of ["light", "night"]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
        });
        const requests = [];
        let fail = false;
        await page.route("**/api/v1/**", async (route) => {
          requests.push(JSON.parse(route.request().postData()));
          await route.fulfill({
            status: fail ? 503 : 200,
            contentType: "application/json",
            body: JSON.stringify({ saved: !fail }),
          });
        });
        await page.goto(`${base}/?owner=${owner ? 1 : 0}`);
        await page.locator("form").first().waitFor();
        await page.evaluate(
          (theme) => (document.body.className = theme),
          theme,
        );
        if (owner) {
          await page
            .getByLabel("Reason for this decision")
            .fill("Reviewed optional reminder safeguards");
          await page.getByLabel("Daily reminder cap").fill("20");
        } else {
          await page
            .getByLabel("Pause my optional rebooking reminders")
            .uncheck();
          await page
            .getByLabel("Default minimum days after a visit")
            .fill("42");
        }
        await page
          .getByRole("button", { name: "Save reminder settings" })
          .click();
        await expect(page.getByRole("status")).toHaveText(
          "Reminder settings saved.",
        );
        expect(requests[0]).toMatchObject(
          owner
            ? { enabled: false, dailyCap: 20, monthlyCap: 100 }
            : { action: "settings", paused: false, minimumDays: 42 },
        );
        if (!owner) {
          await page.getByLabel("Isolated service: minimum days").fill("56");
          await page
            .getByRole("button", { name: "Save service interval" })
            .click();
          await expect.poll(() => requests.length).toBe(2);
          expect(requests[1]).toMatchObject({
            action: "service",
            minimumDays: 56,
          });
        }
        fail = true;
        if (owner)
          await page
            .getByLabel("Reason for this decision")
            .fill("Keep my changed explanation");
        await page
          .getByRole("button", { name: "Save reminder settings" })
          .click();
        await expect(page.getByRole("status")).toContainText("Could not save");
        await expect(
          page.getByRole("button", { name: "Save reminder settings" }),
        ).toBeEnabled();
        if (owner)
          await expect(page.getByLabel("Reason for this decision")).toHaveValue(
            "Keep my changed explanation",
          );
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
        ).toBeLessThanOrEqual(1);
        checks.push({ owner, width, theme, requests: requests.length });
        await page.close();
      }
  console.log(JSON.stringify({ fixtureOnly: true, checks }, null, 2));
} finally {
  await browser.close();
  server.close();
}
