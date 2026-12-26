// Offline verification of the inventory, never a substitute for an Owner restore.
// Only the repository's empty, disposable PGlite database is accepted. No database
// URL, file, credential, external mail service or archive is used as input.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { migrationPlan } from "./migration-plan.mjs";

const sql = await readFile(
  new URL("./recovery-inventory.sql", import.meta.url),
  "utf8",
);
async function inventory(db) {
  await db.exec("BEGIN READ ONLY");
  try {
    const result = await db.query(sql);
    return Object.fromEntries(
      result.rows.map((r) => [r.section, [Number(r.objects), r.fingerprint]]),
    );
  } finally {
    await db.exec("ROLLBACK");
  }
}
const source = new PGlite();
let archive, expected;
try {
  await source.exec(`CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.auth_id',true),'')::uuid $$;`);
  for (const m of await migrationPlan())
    await source.exec(await readFile(m.url, "utf8"));
  await source.exec(
    "INSERT INTO auth.users(id,email) VALUES(gen_random_uuid(),'restore@example.test')",
  );
  expected = await inventory(source);
  for (const section of [
    "tables",
    "relation_grants",
    "routines",
    "memberships",
    "constraints",
    "policies",
  ]) {
    assert.ok(expected[section][0] > 0);
    assert.match(expected[section][1], /^[0-9a-f]{64}$/);
  }
  assert.equal(expected.auth_users[0], 1);
  archive = await source.dumpDataDir("gzip");
} finally {
  await source.close();
}
const restored = new PGlite({ loadDataDir: archive });
try {
  assert.deepEqual(await inventory(restored), expected);
  const { rows } = await restored.query(
    "SELECT count(*)::int AS n FROM auth.users WHERE email='restore@example.test'",
  );
  assert.equal(rows[0].n, 1);
  // Deliberately change *only* the throwaway restored instance as a negative control.
  await restored.exec(
    "REVOKE EXECUTE ON FUNCTION beauty.support_case(uuid,text,boolean) FROM beauty_app",
  );
  const changed = await inventory(restored);
  assert.notEqual(changed.routines[1], expected.routines[1]);
  assert.deepEqual(changed.policies, expected.policies);
  console.log(
    "Isolated fixture only: archive reopened in a fresh engine; inventory and synthetic Auth row matched; routine access drift detected. Production recovery NOT verified.",
  );
} finally {
  await restored.close();
}
