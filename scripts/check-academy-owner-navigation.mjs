// Synthetic browser fixture. Does not authenticate or contact application APIs.
import { build } from "esbuild";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
const directory = await mkdtemp(join(tmpdir(), "glohaus-academy-ui-"));
let browser, server;
try {
  const image = join(directory, "image.tsx");
  await writeFile(
    image,
    `import React from ${JSON.stringify(resolve("node_modules/react/index.js"))}; export default function Image({fill,priority,unoptimized,sizes,...props}){return <img {...props} style={fill?{position:'absolute',width:'100%',height:'100%',...props.style}:props.style} />}`,
  );
  const link = join(directory, "link.tsx");
  await writeFile(
    link,
    `import React from ${JSON.stringify(resolve("node_modules/react/index.js"))}; export default function Link({prefetch,children,...props}){return <a {...props}>{children}</a>}`,
  );
  await build({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {OwnerVisualPreview} from './src/components/academy/owner-visual-preview';createRoot(document.getElementById('root')).render(<OwnerVisualPreview integrated />);`,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: "esm",
    jsx: "automatic",
    outfile: join(directory, "app.js"),
    alias: {
      "react/jsx-runtime": resolve("node_modules/react/jsx-runtime.js"),
      "@": resolve("src"),
      "next/link": link,
      "next/image": image,
      "@/components/branded-link": link,
    },
    logLevel: "silent",
  });
  server = createServer(async (req, res) => {
    try {
      if (req.url === "/images/academy/masterclass-hero.webp") {
        res.setHeader("Content-Type", "image/webp");
        res.end(
          await readFile(
            resolve("public/images/academy/masterclass-hero.webp"),
          ),
        );
      } else if (req.url === "/app.js" || req.url === "/app.css") {
        res.setHeader(
          "Content-Type",
          req.url.endsWith(".css") ? "text/css" : "application/javascript",
        );
        res.end(await readFile(join(directory, req.url.slice(1))));
      } else {
        res.setHeader("Content-Type", "text/html");
        res.end(
          '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>:root{--ui-text:#151515;--ui-muted:#444;--ui-surface:white;--ui-border:#ddd;--ui-accent:#d82472;--ui-on-accent:white;--ui-radius:16px;--ui-surface-muted:#f5eeee;--font-serif:Georgia}*{box-sizing:border-box}:root[data-theme=night]{--ui-text:#f7efeb;--ui-muted:#c7b9c0;--ui-surface:#231d1f;--ui-border:#a08895;--ui-surface-muted:#30272c;--ui-accent:#f19cbd;--ui-on-accent:#30121f}body{margin:0;font-family:Arial;background:var(--ui-surface)}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>',
        );
      }
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  if (process.env.GLOHAUS_ACADEMY_FIXTURE_ONLY === "true") {
    console.log(`Academy fixture: http://127.0.0.1:${server.address().port}`);
    await new Promise(() => {});
  }
  browser = await chromium.launch({
    executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined,
    args: ["--no-sandbox"],
  });
  const results = [];
  await mkdir("reports", { recursive: true });
  for (const width of [390, 768, 1440]) {
    for (const theme of ["light", "night"]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const calls = [];
      page.on("request", (r) => {
        if (r.url().includes("/api/")) calls.push(r.url());
      });
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      await page
        .getByRole("heading", { name: "Master your craft.", exact: true })
        .waitFor();
      await page
        .getByRole("heading", { name: "Upcoming masterclasses", exact: true })
        .waitFor();
      await page
        .getByRole("img", {
          name: "A beauty educator demonstrating makeup techniques to a small class",
        })
        .waitFor();
      if (
        (await page
          .getByRole("link", { name: "My Learning", exact: true })
          .getAttribute("href")) !== "/academy/bookings"
      )
        throw new Error("Learning destination mismatch");
      await page
        .getByRole("searchbox", { name: "What do you want to learn?" })
        .fill("no-such-course-fixture");
      await page
        .getByRole("heading", { name: "No masterclasses found" })
        .waitFor();
      await page
        .getByRole("searchbox", { name: "What do you want to learn?" })
        .fill("");
      const hero = await page
        .getByRole("region", { name: "Master your craft.", exact: true })
        .evaluate((element) => {
          const copy = element.children[0].getBoundingClientRect(),
            image = element.children[1].getBoundingClientRect();
          return {
            sideBySide:
              image.left > copy.left && Math.abs(image.top - copy.top) < 2,
            stacked: image.top >= copy.bottom - 1,
          };
        });
      if (width > 600 ? !hero.sideBySide : !hero.stacked)
        throw new Error("Approved hero layout was not preserved");
      const searchColumns = await page
        .getByRole("search")
        .evaluate(
          (element) =>
            getComputedStyle(element).gridTemplateColumns.split(" ").length,
        );
      if (searchColumns !== (width > 600 ? 4 : 2))
        throw new Error("Responsive search layout mismatch");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      if (overflow || calls.length)
        throw new Error("Academy fixture overflow or API side effect");
      await page.getByLabel("Location", { exact: true }).fill("Bristol");
      await page
        .getByRole("heading", { name: "No masterclasses found" })
        .waitFor();
      await page.getByRole("button", { name: "Clear filters" }).click();
      await page.getByRole("button", { name: "Braiding", exact: true }).click();
      await page
        .getByRole("link", { name: "View Braiding foundations", exact: true })
        .waitFor();
      if (
        await page
          .getByRole("link", {
            name: "View Create short-form beauty content",
            exact: true,
          })
          .count()
      )
        throw new Error("Category did not filter");
      await page
        .getByRole("button", { name: "All courses", exact: true })
        .click();
      await page.getByText("Training options", { exact: true }).click();
      await page
        .getByRole("combobox", { name: "Training format", exact: true })
        .selectOption("online");
      await page
        .getByRole("heading", { name: "No masterclasses found" })
        .waitFor();
      await page.getByRole("button", { name: "Clear filters" }).click();
      await page.getByText("Training options", { exact: true }).click();
      await page
        .getByLabel("Course date (UK time)", { exact: true })
        .fill("2027-02-20");
      await page
        .getByRole("link", { name: "View Braiding foundations", exact: true })
        .waitFor();
      if (
        await page
          .getByRole("link", {
            name: "View Create short-form beauty content",
            exact: true,
          })
          .count()
      )
        throw new Error("Date did not filter");
      await page.getByLabel("Course date (UK time)", { exact: true }).fill("");
      await page.screenshot({
        path: `reports/academy-marketplace-${width}-${theme}.png`,
        fullPage: true,
      });
      results.push({
        width,
        theme,
        search: true,
        category: true,
        location: true,
        date: true,
        format: true,
        learningLink: true,
        overflow: false,
        apiCalls: calls.length,
      });
      await page.close();
    }
  }
  console.log(
    JSON.stringify({
      scope: "fictional browser fixture, no authentication or payments",
      results,
    }),
  );
} finally {
  await browser?.close();
  if (server) await new Promise((r) => server.close(r));
  await rm(directory, { recursive: true, force: true });
}
