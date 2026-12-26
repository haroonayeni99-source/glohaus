// Use a disposable normal Chrome profile. Do not simulate standalone mode,
// intercept the network, write to a user's installation or use account cookies.
import { chromium, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
export async function installedNavigation(base) {
  const profile = await mkdtemp(join(tmpdir(), "glohaus-installed-"));
  const manifestId = base + "/";
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined,
      headless: true,
      viewport: null,
      args: ["--no-sandbox"],
    });
    const entry = await context.newPage();
    await entry.goto(base + "/academy");
    const browser = context.browser();
    const protocol = await browser.newBrowserCDPSession();

    await protocol.send("PWA.install", {
      manifestId,
      installUrlOrBundleUrl: base + "/academy",
    });
    try {
      // Move the current in-scope tab into its installed app window. This
      // retains the same page even on Chrome builds that reparent a tab.
      const cdp = await context.newCDPSession(entry);
      await cdp.send("PWA.openCurrentPageInApp", { manifestId });
      const app = entry;
      await expect
        .poll(
          () =>
            app.evaluate(
              () => matchMedia("(display-mode: standalone)").matches,
            ),
          { timeout: 15000 },
        )
        .toBe(true);
      await app.waitForURL(base + "/academy");
      await app
        .getByRole("heading", { name: "Master your craft.", exact: true })
        .waitFor();
      expect(
        await app.evaluate(
          () => matchMedia("(display-mode: standalone)").matches,
        ),
      ).toBe(true);
      for (const width of [1440, 390]) {
        await app.setViewportSize({ width, height: 900 });
        const nav = app.getByRole("navigation", {
          name: "Main navigation",
          exact: true,
        });
        for (const name of [
          "Find a Professional",
          "Discover",
          "Services",
          "Products",
          "Academy",
        ]) {
          await expect(
            nav.getByRole("link", { name, exact: true }),
          ).toBeVisible();
        }
        await nav.getByText("More", { exact: true }).click();
        const menu = nav.getByRole("navigation", {
          name: "More links",
          exact: true,
        });
        const home = menu.getByRole("link", { name: "Home", exact: true });
        await expect(home).toHaveAttribute("href", "/");
        await expect(
          menu.getByRole("link", {
            name: /Owner|Professional Hub|Academy training|Manage Courses/,
          }),
        ).toHaveCount(0);
        await home.click();
        await expect(app).toHaveURL(base + "/");
        await app.goto(base + "/academy");
        await expect(
          nav.getByRole("link", { name: "Academy", exact: true }),
        ).toBeVisible();
        expect(
          await app.evaluate(
            () => matchMedia("(display-mode: standalone)").matches,
          ),
        ).toBe(true);
      }
      console.log(
        "Installed Chrome app: launch, standalone display, Academy, More and Home passed at 1440px and 390px",
        base,
      );
      return { standalone: true, widths: [1440, 390], menu: true, home: true };
    } finally {
      if (!entry.isClosed()) await entry.close();
      await protocol.send("PWA.uninstall", { manifestId });
    }
  } finally {
    await context?.close();
    await rm(profile, { force: true, recursive: true });
  }
}
