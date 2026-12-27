import { installedNavigation } from "./installed-navigation.mjs";
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
const live = process.env.GLOHAUS_LIVE_CHECK === "true";
const base = live ? "https://www.glohaus.shop" : "http://127.0.0.1:3044";
const server = live
  ? null
  : spawn(
      "pnpm",
      ["exec", "next", "start", "--hostname", "127.0.0.1", "--port", "3044"],
      { stdio: ["ignore", "pipe", "pipe"], env: process.env },
    );
let browser;
let serverOutput = "";
for (const stream of [server?.stdout, server?.stderr]) stream?.on("data", chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-6000); });
let lastStatus = null;
try {
  let ready = false;
  for (let i = 0; i < (live ? 150 : 60); i++) {
    try {
      const response = await fetch(base + "/academy", {
        signal: AbortSignal.timeout(10000),
      });
      const html = await response.text();
      lastStatus = response.status;
      if (response.ok && html.includes("Master your craft.")) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!ready) throw Error(`Public Academy did not become available (HTTP ${lastStatus ?? "unreachable"}; server exit ${server?.exitCode ?? "running"}).\n${serverOutput}`);
  browser = await chromium.launch({
    executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined,
    args: ["--no-sandbox"],
  });
  await mkdir("reports", { recursive: true });
  const results = [];
  for (const width of [390, 768, 1440])
    for (const theme of ["light", "night"]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        locale: "en-GB",
      });
      await context.addInitScript(
        (theme) => localStorage.setItem("glohaus-theme", theme),
        theme,
      );
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const response = await page.goto(base + "/academy");
      if (response.status() !== 200) throw Error("Public Academy status");
      await page
        .getByRole("heading", { name: "Master your craft.", exact: true })
        .waitFor();
      await page
        .getByRole("link", { name: "Find Courses", exact: true })
        .first()
        .waitFor();
      const nav = page.getByRole("navigation", {
        name: "Main navigation",
        exact: true,
      });
      for (const name of ["Find a Professional", "Discover", "Services", "Products", "Academy"]) {
        try {
          await nav.getByRole("link", { name, exact: true }).waitFor({state:"visible"});
        } catch (error) {
          await page.screenshot({path:`reports/academy-public-failure-${width}-${theme}.png`,fullPage:true});
          console.log(await page.locator('nav[aria-label="Main navigation"]').evaluate(el=>({html:el.outerHTML,display:getComputedStyle(el).display,parent:el.parentElement.outerHTML.slice(0,500)})));
          throw error;
        }
      }
      const body = await page.locator("main#main").innerText();
      if (
        /Owner only|Owner Control|fictional|Example venue|preview-braids|My Learning|Become a Trainer/.test(
          body,
        )
      )
        throw Error("Private/sample content in public marketplace");
      await nav.getByText("More", { exact: true }).click();
      await nav.getByRole("link", { name: "FAQ", exact: true }).waitFor();
      await nav.getByRole("link", { name: "Home", exact: true }).waitFor();
      const panel = nav.getByRole("navigation", { name: "More links", exact: true });
      if (await panel.getByRole("link", { name: "Owner/Admin", exact: true }).count())
        throw Error("Owner controls in public menu");
      const home = panel.getByRole("link", {name:"Home",exact:true});
      if ((await home.getAttribute("href")) !== "/" ||
          await panel.getByRole("link",{name:/Academy training|My Learning|Professional Hub|Manage Courses|Academy Management/}).count())
        throw Error("Incorrect signed-out destinations");
      await home.focus();
      await page.keyboard.press("Escape");
      if (await home.isVisible()) throw Error("More did not close on Escape");
      await page
        .getByRole("searchbox", { name: "What do you want to learn?" })
        .fill("braiding");
      await page
        .getByRole("button", { name: "Clear filters", exact: true })
        .click();
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        )
      )
        throw Error("Public layout overflows");
      const hero = await page
        .getByRole("region", { name: "Master your craft.", exact: true })
        .evaluate((el) => {
          const a = el.children[0].getBoundingClientRect(),
            b = el.children[1].getBoundingClientRect();
          return {
            split: b.left > a.left && Math.abs(a.top - b.top) < 2,
            stacked: b.top >= a.bottom - 1,
          };
        });
      if (width > 600 ? !hero.split : !hero.stacked)
        throw Error("Approved hero layout changed");
      if (errors.length) throw Error(errors.join("; "));
      await page.screenshot({
        path: `reports/academy-public-${live ? "live" : "local"}-${width}-${theme}.png`,
        fullPage: true,
      });
      results.push({
        width,
        theme,
        signedOut: true,
        status: 200,
        publicNavigation: true,
        noPrivateOrSamples: true,
        noOverflow: true,
      });
      if (live) {
        const api = await page.request.get(base + "/api/academy/catalogue");
        if (api.status() !== 200)
          throw Error("Live public catalogue unavailable");
        const data = await api.json();
        if (
          data.userId ||
          data.bookings?.length ||
          data.cases?.length ||
          data.courses.some((c) => !/^[-0-9a-f]{36}$/i.test(c.id))
        )
          throw Error("Public data projection unsafe");
        await page.goto(base + "/account/learning");
        if (!page.url().includes("/sign-in"))
          throw Error("My Learning is not private");
        await page.goto(base + "/professional/academy");
        if (!page.url().includes("/sign-in"))
          throw Error("Trainer hub is not private");
      }
      await page.goto(base + "/academy/courses/preview-braids");
      await page
        .getByRole("heading", { name: "This page isn’t here.", exact: true })
        .waitFor();
      await context.close();
    }
  const installed = await installedNavigation(base);
  await writeFile(
    `reports/academy-public-${live ? "live" : "local"}.json`,
    JSON.stringify(
      {
        base,
        installed,
        scope: "anonymous real page; no payments or account writes",
        results,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ base, results }));
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
