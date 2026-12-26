// Automatic component layout checks; not authenticated production acceptance.
import { chromium, webkit, expect } from "@playwright/test";
process.env.GLOHAUS_UI_AUDIT_ENTRY =
  "tests/fixtures/professional-workspace-entry.tsx";
const { server } = await import("./ui-audit.mjs");
try {
  for (const [engine, implementation] of [
    ["chromium", chromium],
    ["webkit", webkit],
  ]) {
    const browser = await implementation.launch(
      engine === "chromium"
        ? {
            args: ["--no-sandbox"],
            executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined,
          }
        : {},
    );
    try {
      for (const width of [320, 390, 768, 1440])
        for (const theme of ["light", "night"]) {
          const page = await browser.newPage({
              viewport: { width, height: 1000 },
            }),
            errors = [];
          page.on("pageerror", (e) => errors.push(e.message));
          await page.route("**/api/**", (route) =>
            route.request().url().endsWith("/notifications/stream")
              ? route.fulfill({
                  status: 200,
                  contentType: "text/event-stream",
                  body: 'event: notifications\ndata: {"unread":0,"notifications":[]}\n\n',
                })
              : route.fulfill({
                  status: 200,
                  json: { notifications: [], unreadCount: 0 },
                }),
          );
          await page.goto(`http://127.0.0.1:3004/professional?theme=${theme}`);
          await page.addStyleTag({
            path: "src/components/professional-workspace.css",
          });
          expect(
            await page.evaluate(() => document.documentElement.dataset.theme),
          ).toBe(theme);
          await expect(
            page.getByRole("heading", {
              name: "Today’s appointments",
              exact: true,
            }),
          ).toBeVisible();
          const shortcuts = page.locator(".pro-nav-group > a");
          expect(
            await shortcuts.evaluateAll((nodes) =>
              nodes.map((el) => el.getAttribute("href")),
            ),
          ).toEqual([
            "/professional",
            "/professional/bookings",
            "/professional/clients",
            "/professional/services",
            "/professional/portfolio",
            "/professional/business/finance",
            "/professional/business/analytics",
            "/professional/settings",
            "/professional/academy",
          ]);
          await expect(shortcuts.last()).toHaveText("Academy training");
          const hubEntry = page.getByRole("link", {
            name: "Become a Trainer",
            exact: true,
          });
          await expect(hubEntry).toBeVisible();
          await expect(hubEntry).toHaveAttribute(
            "href",
            "/professional/academy",
          );
          await expect(
            page.getByRole("heading", {
              name: "Build your community. Unlock LIVE.",
            }),
          ).toHaveCount(0);
          await expect(
            page.getByRole("heading", { name: "Your referral code" }),
          ).toHaveCount(0);
          const navigation = page.getByRole("navigation", {
            name:
              width >= 1100
                ? "Professional business navigation"
                : "Professional mobile navigation",
            exact: true,
          });
          await expect(navigation).toBeVisible();
          await expect(navigation.locator('[aria-current="page"]')).toHaveCount(
            1,
          );
          for (const link of await navigation.getByRole("link").all()) {
            const box = await link.boundingBox();
            expect(box.height).toBeGreaterThanOrEqual(44);
          }
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          expect(errors).toEqual([]);
          if (width === 1440) {
            const submenu = page.getByLabel("Bookings submenu", {
              exact: true,
            });
            await submenu.focus();
            await page.keyboard.press("Enter");
            await expect(
              page.getByRole("navigation", {
                name: "Bookings tools",
                exact: true,
              }),
            ).toBeVisible();
            await page.keyboard.press("Enter");
            await expect(
              page.getByRole("navigation", {
                name: "Bookings tools",
                exact: true,
              }),
            ).toBeHidden();
          }
          if (width < 1100) {
            await expect(navigation.getByRole("link")).toHaveCount(5);
            await expect(
              navigation.getByRole("link", { name: "More", exact: true }),
            ).toHaveAttribute("href", "/professional/more");
          }
          await page.screenshot({
            path: `reports/professional-workspace-${engine}-${width}-${theme}.png`,
            fullPage: true,
          });
          console.log(
            JSON.stringify({
              engine,
              width,
              theme,
              eightSections: true,
              navigation: true,
              noOverflow: true,
            }),
          );
          await page.close();
        }
    } finally {
      await browser.close();
    }
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
}
