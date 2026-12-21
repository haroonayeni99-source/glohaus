import { createRequire } from "node:module";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const root = process.cwd(),
  require = createRequire(root + "/package.json"),
  { chromium, expect } = require("@playwright/test"),
  { Client } = require("pg");
const { migrationPlan } = await import(root + "/scripts/migration-plan.mjs");
// This test only runs against the fresh TLS cluster created by the companion script.
assert.ok(
  !process.env.VERCEL &&
    process.env.GLOHAUS_FIXTURE_PASSWORD &&
    process.env.NODE_EXTRA_CA_CERTS,
);
const db = new Client({
  host: "127.0.0.1",
  port: 5433,
  user: "postgres",
  password: process.env.GLOHAUS_FIXTURE_PASSWORD,
  ssl: { rejectUnauthorized: true },
  database: "glohaus_seller_validation",
});
await db.connect();
await db.query(
  `CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.auth_id',true),'')::uuid $$;`,
);
for (const m of await migrationPlan())
  await db.query(await readFile(m.url, "utf8"));
// Mirror the already deployed feed table which predates the shared migration plan.
await db.query(
  await readFile("db/proposals/20261122_calendar_subscriptions.sql", "utf8"),
);
const password = randomUUID();
await db.query(
  "CREATE ROLE local_runtime LOGIN NOINHERIT PASSWORD '" +
    password +
    "'; GRANT beauty_app TO local_runtime",
);
const hook = randomUUID();
await db.query(
  "CREATE ROLE local_pay LOGIN NOINHERIT PASSWORD '" +
    password +
    "'; GRANT beauty_payment_worker TO local_pay",
);
const now = Math.floor(Date.now() / 1000),
  ids = {};
for (const name of ["owner", "trainer", "learner", "other"]) {
  let auth = randomUUID(),
    id = randomUUID(),
    email = name + "@example.test";
  ids[name] = { auth, id, email };
  await db.query(
    "INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES ($1,$2,$3,$4)",
    [id, auth, email, name],
  );
  await db.query("INSERT INTO beauty.user_roles(user_id,role) VALUES($1,$2)", [
    id,
    name === "owner" ? "owner" : "customer",
  ]);
}
await db.query(
  "INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'professional')",
  [ids.trainer.id],
);
await db.query(
  "INSERT INTO beauty.professional_profiles(user_id,business_name) VALUES($1,'Fictional studio')",
  [ids.trainer.id],
);
const { publicKey, privateKey } = generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
});
const jwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: "local",
  alg: "ES256",
  use: "sig",
};
const url = "http://127.0.0.1:3921",
  base = "http://localhost:3922";
// Local identity issuer for fictional sessions. The app verifies signatures via Supabase getClaims.
const auth = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(
    JSON.stringify(req.url.endsWith("jwks.json") ? { keys: [jwk] } : true),
  );
});
await new Promise((resolve) => auth.listen(3921, "127.0.0.1", resolve));
const enc = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
function session(name, mfa = true) {
  let { auth: sub, email } = ids[name];
  const jwt =
    enc({ alg: "ES256", typ: "JWT", kid: "local" }) +
    "." +
    enc({
      sub,
      email,
      role: "authenticated",
      aud: "authenticated",
      iss: url + "/auth/v1",
      iat: now,
      exp: now + 3600,
      aal: mfa ? "aal2" : "aal1",
      amr: mfa ? [{ method: "totp", timestamp: now }] : [],
    });
  const access_token =
    jwt +
    "." +
    sign("sha256", Buffer.from(jwt), {
      key: privateKey,
      dsaEncoding: "ieee-p1363",
    }).toString("base64url");
  return {
    name: "sb-127-auth-token",
    value:
      "base64-" +
      enc({
        access_token,
        refresh_token: randomUUID(),
        expires_at: now + 3600,
        token_type: "bearer",
        user: { id: sub, email, role: "authenticated" },
      }),
    url: base,
  };
}
const app = spawn(process.execPath, [".next/standalone/server.js"], {
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: "production",
    HOSTNAME: "127.0.0.1",
    PORT: "3922",
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "isolated",
    DATABASE_URL:
      "postgres://local_runtime:" +
      password +
      "@127.0.0.1:5433/glohaus_seller_validation",
    NODE_EXTRA_CA_CERTS: process.env.NODE_EXTRA_CA_CERTS,
    PAYMENT_DATABASE_URL:
      "postgres://local_pay:" +
      password +
      "@127.0.0.1:5433/glohaus_seller_validation",
    BUSINESS_TOOLS_ENCRYPTION_KEY: (randomUUID() + randomUUID()).replaceAll(
      "-",
      "",
    ),
    CALENDAR_SUBSCRIPTION_ENABLED: "true",
    ACADEMY_LOCAL_VALIDATION: "true",
    ACADEMY_TEST_PAYMENTS: "true",
    ACADEMY_STRIPE_TEST_SECRET: "sk_test_" + randomUUID(),
    ACADEMY_STRIPE_TEST_WEBHOOK_SECRET: hook,
    OWNER_RELEASE_CONTROLS_ENABLED: "true",
    ACADEMY_ENABLED: "true",
    ACADEMY_APPROVED: "true",
    PROFESSIONAL_BUSINESS_SUITE_ENABLED: "true",
  },
  stdio: "inherit",
});
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.GLOHAUS_TEST_BROWSER || undefined,
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Isolated app startup failed")),
      15000,
    );
    app.on("exit", () => reject(new Error("Isolated app stopped")));
    async function check() {
      if (app.exitCode !== null) return;
      try {
        await fetch(base + "/api/v1/admin/releases");
        clearTimeout(timeout);
        resolve();
      } catch {
        setTimeout(check, 150);
      }
    }
    void check();
  });
  const client = async (name, mfa = true) => {
    let c = await browser.newContext({ baseURL: base });
    await c.addCookies([session(name, mfa)]);
    return c;
  };
  const owner = await client("owner"),
    weak = await client("owner", false),
    student = await client("learner"),
    trainer = await client("trainer"),
    other = await client("other");
  const admin = "/api/v1/admin/releases",
    api = "/api/v1/academy";
  async function call(c, path, data, code = 200) {
    let resp = await c.request.fetch(path, {
      method: data ? "POST" : "GET",
      headers: { origin: base },
      data,
    });
    if (resp.status() !== code)
      console.log(
        "unexpected",
        path,
        data?.action,
        resp.status(),
        (await resp.text()).slice(0, 170),
      );
    assert.equal(resp.status(), code);
    return resp.json();
  }
  let result = await call(owner, admin);
  assert.equal(result.settings.length, 22);
  await call(weak, admin, null, 403);
  await call(student, admin, null, 403);
  console.log("22 features read, MFA and role checks passed");
  const page = await owner.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.log(e.message.slice(0, 100)));
  await page.goto("/admin/releases");
  const box = page.locator('section[aria-label="Release settings"]');
  await expect(box.locator("select").first()).toBeEnabled();
  await box.locator("select").first().selectOption("academy");
  const click = async (label, path = admin) => {
    await box.locator("textarea").fill("Isolated access verification");
    const res = page.waitForResponse(
      (r) => r.url() === base + path && r.request().method() === "POST",
    );
    await box.getByRole("button", { name: label, exact: true }).click();
    const r = await res;
    if (!r.ok()) console.log(await r.text(), r.request().headers().origin);
    assert.equal(r.status(), 200);
    await expect(box.locator("textarea")).toHaveValue("");
  };
  for (const mode of [
    "public",
    "coming_soon",
    "hidden",
    "paused",
    "owner_only",
    "invite_only",
  ]) {
    await box.locator("select").last().selectOption(mode);
    await click("Save mode");
    await call(student, api, null, mode === "public" ? 200 : 404);
    console.log("mode checked", mode);
  }
  await box.getByText("Invitations", { exact: true }).click();
  await box.getByLabel("User account ID").fill(ids.learner.id);
  await box
    .locator("input[type=datetime-local]")
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await click("Grant invitation", admin + "/invitations");
  await call(student, api);
  await call(other, api, null, 404);
  await click("Revoke invitation", admin + "/invitations");
  await call(student, api, null, 404);
  await call(
    owner,
    admin,
    { feature: "academy", revision: 1, mode: "public", reason: "stale update" },
    409,
  );
  assert.equal((await call(owner, admin)).audit.length, 8);
  console.log("invite, isolation, revoke, revision conflict, audit passed");
  await import("./academy.mjs").then((m) =>
    m.run({
      owner,
      trainer,
      student,
      other,
      call,
      api,
      admin,
      ids,
      db,
      base,
      hook,
    }),
  );
} finally {
  await browser?.close();
  app.kill();
  auth.close();
  await db.end();
}
