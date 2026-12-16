// Controlled, explicitly labelled UI examples; never authenticated acceptance.
import { build } from "esbuild";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
await mkdir("reports/loading", { recursive: true });
await build({
  entryPoints: ["tests/fixtures/loading-experience.tsx"],
  outfile: "reports/loading/demo.js",
  bundle: true,
  platform: "browser",
  jsx: "automatic",
  alias: { "@": process.cwd() + "/src" },
  define: { "process.env.NODE_ENV": '"production"' },
});
const css = await readFile("src/components/loading-dots.css", "utf8");
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:var(--bg,#f5f2ee);color:var(--ui-text,#855247);font:16px system-ui}main{max-width:1100px;margin:auto;padding:24px}article{margin:20px 0;padding:20px;border:1px solid #b97d6955;border-radius:14px}button{padding:14px 24px;border-radius:24px;border:1px solid #b97d69;color:inherit;background:transparent}header img{width:170px;height:72px;object-fit:cover}small{display:block}.night{--bg:#111;--ui-text:#e0a594;--ui-surface-muted:#31282a;--rose:#dba08d;--rose-dark:#855247}.example-logo-night{display:none}.night .example-logo-light{display:none}.night .example-logo-night{display:block}${css}</style></head><body><div id="root"></div><script src="/demo.js"></script></body></html>`;
const server = createServer(async (req, res) => {
  res.setHeader(
    "Content-Type",
    req.url === "/demo.js"
      ? "text/javascript"
      : req.url?.includes(".png")
        ? "image/png"
        : "text/html",
  );
  res.end(
    req.url === "/demo.js"
      ? await readFile("reports/loading/demo.js")
      : req.url?.includes(".png")
        ? await readFile("public" + req.url)
        : html,
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({
  executablePath: process.env.GLOHAUS_TEST_BROWSER || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  for (const [device, width] of [
    ["desktop", 1440],
    ["mobile", 390],
  ])
    for (const theme of ["light", "night"]) {
      const page = await browser.newPage({
        viewport: { width, height: 1200 },
        reducedMotion: "reduce",
      });
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      await page.evaluate((theme) => (document.body.className = theme), theme);
      await page
        .getByRole("button", { name: "Start example operation" })
        .click();
      await page.getByRole("status", { name: "Loading", exact: true }).first().waitFor();
      await page.screenshot({
        path: `reports/loading/${device}-${theme}.png`,
        fullPage: true,
      });
      await page
        .getByRole("button", { name: "Complete example operation" })
        .click();
      if (
        await page.locator(".gh-navigation-flow,.glohaus-loading-dots").count()
      )
        throw Error("Pending indicators survived completion");
      await page.close();
    }
} finally {
  await browser.close();
  server.close();
}
console.log("Four responsive/theme examples and completion checks passed.");
