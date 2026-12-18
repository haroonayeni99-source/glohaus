import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
it("uses append-only owner-isolated acceptance evidence without manufactured historical records", async () => {
  const db = new PGlite();
  const one = "11111111-1111-4111-8111-111111111111",
    two = "22222222-2222-4222-8222-222222222222";
  try {
    await db.exec(`CREATE ROLE beauty_app;CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA beauty;GRANT USAGE ON SCHEMA beauty TO beauty_app;
 CREATE TABLE beauty.users(id uuid PRIMARY KEY,auth_id text,status text,deleted_at timestamptz,restricted_until timestamptz);CREATE TABLE beauty.user_roles(user_id uuid,role text);
 CREATE FUNCTION beauty.auth_id() RETURNS text LANGUAGE sql AS $$SELECT current_setting('app.auth_id',true)$$;
 GRANT SELECT ON beauty.users,beauty.user_roles TO beauty_app;
 INSERT INTO beauty.users VALUES('${one}','one','active',null,null),('${two}','two','active',null,null);INSERT INTO beauty.user_roles VALUES('${two}','professional');`);
    await db.exec(
      readFileSync(
        "db/migrations/20261218163847_legal_acceptance_records.sql",
        "utf8",
      ),
    );
    expect(
      (await db.query("SELECT * FROM beauty.legal_acceptances")).rows,
    ).toHaveLength(0);
    await db.exec(
      "SET ROLE beauty_app;SELECT set_config('app.auth_id','one',false)",
    );
    const insert =
      "INSERT INTO beauty.legal_acceptances(user_id,document,version,adult_confirmed) VALUES($1,$2,'2026-12-18',$3) ON CONFLICT DO NOTHING";
    await db.query(insert, [one, "terms", false]);
    await db.query(insert, [one, "terms", false]);
    expect(
      (await db.query("SELECT * FROM beauty.legal_acceptances")).rows,
    ).toHaveLength(1);
    await expect(db.query(insert, [two, "terms", false])).rejects.toThrow();
    await expect(
      db.query(insert, [one, "professional-terms", true]),
    ).rejects.toThrow();
    await db.exec("SELECT set_config('app.auth_id','two',false)");
    expect(
      (await db.query("SELECT * FROM beauty.legal_acceptances")).rows,
    ).toHaveLength(0);
    await expect(
      db.query(insert, [two, "professional-terms", false]),
    ).rejects.toThrow();
    await db.query(insert, [two, "professional-terms", true]);
    await expect(
      db.exec("UPDATE beauty.legal_acceptances SET accepted_at=now()"),
    ).rejects.toThrow();
    await expect(
      db.exec("DELETE FROM beauty.legal_acceptances"),
    ).rejects.toThrow();
    await expect(
      db.exec(
        `INSERT INTO beauty.legal_acceptances(user_id,document,version,accepted_at) VALUES('${two}','terms','2026-12-18','2000-01-01')`,
      ),
    ).rejects.toThrow();
    await db.exec("RESET ROLE;SET ROLE anon");
    await expect(
      db.query("SELECT * FROM beauty.legal_acceptances"),
    ).rejects.toThrow();
  } finally {
    await db.close();
  }
});
