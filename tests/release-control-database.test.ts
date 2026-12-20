import { releaseCatalogue } from "@/modules/release-control/catalogue";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, applyTestMigrations } from "./test-database";

const db = await createTestDatabase();
const learner = "11111111-1111-4111-8111-111111111111";
const owner = "owner-identity";
const grant =
  "SELECT beauty.owner_release_invitation('academy',$1,now()+interval '1 day',false,'Pilot access')";
const access = "SELECT beauty.feature_release_access('academy',$1) AS access";
const update =
  "SELECT beauty.owner_set_release_mode('academy','invite_only',1,'Private pilot') AS revision";
const overview = "SELECT beauty.owner_release_overview() AS data";

function run(
  sql: string,
  values: unknown[] = [],
  identity = owner,
  verified = true,
) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE beauty_app");
    await tx.query(
      "SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",
      [identity, String(verified)],
    );
    return (await tx.query(sql, values)).rows;
  });
}

beforeAll(async () => {
  await applyTestMigrations(db);
  await db.exec(`
    INSERT INTO beauty.users(auth_id,email,display_name) VALUES ('owner-identity','owner@example.test','Owner');
    INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES ('${learner}','learner','learner@example.test','Learner');
    INSERT INTO beauty.user_roles(user_id,role) SELECT id,'owner' FROM beauty.users WHERE auth_id='owner-identity';
  `);
}, 60000);
afterAll(async () => db.close());

// Reset only the disposable test fixtures. This keeps tests independent, including
// in diagnostic runs that select a single concurrency or invitation case.
beforeEach(async () => {
  await db.exec(
    "TRUNCATE beauty.feature_release_invitations,beauty.feature_release_audit; UPDATE beauty.feature_release_settings SET mode='hidden',revision=1 WHERE feature='academy'; UPDATE beauty.users SET status='active',restricted_until=NULL WHERE auth_id='learner'",
  );
});
describe.sequential("release controls on the complete migration chain", () => {
  it("matches the release catalogue and enforces RLS even if a read grant is added", async () => {
    const [{ data }] = (await run(overview)) as {
      data: { settings: { feature: string; mode: string }[] };
    }[];
    expect(
      Object.fromEntries(data.settings.map((s) => [s.feature, s.mode])),
    ).toEqual(
      Object.fromEntries(releaseCatalogue.map((f) => [f.id, f.recommended])),
    );
    await expect(
      db.transaction(async (tx) => {
        await tx.exec(
          "GRANT SELECT ON beauty.feature_release_settings TO beauty_app; SET LOCAL ROLE beauty_app",
        );
        expect(
          (await tx.query("SELECT * FROM beauty.feature_release_settings"))
            .rows,
        ).toEqual([]);
        throw Error("ROLL_BACK_TEMPORARY_GRANT");
      }),
    ).rejects.toThrow("ROLL_BACK_TEMPORARY_GRANT");
  });
  it("rolls back the mode update if the audit cannot be appended", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec(
          "REVOKE INSERT ON beauty.feature_release_audit FROM beauty_admin_ops; SET LOCAL ROLE beauty_app",
        );
        await tx.query(
          "SELECT set_config('app.auth_id',$1,true), set_config('app.admin_verified','true',true)",
          [owner],
        );
        await tx.query(update);
      }),
    ).rejects.toThrow(/permission denied/);
    expect(await run(access, [null])).toMatchObject([
      { access: { mode: "hidden", invited: false } },
    ]);
  });
  it("enforces Owner role and verified session for settings, invitations and audit reads", async () => {
    for (const sql of [
      overview,
      update,
      grant,
      "SELECT beauty.owner_release_audit_page()",
    ]) {
      const args = sql === grant ? [learner] : [];
      await expect(run(sql, args, "learner")).rejects.toThrow("FORBIDDEN");
      await expect(run(sql, args, owner, false)).rejects.toThrow("FORBIDDEN");
    }
  });
  it("restricts runtime privileges and protects obligations", async () => {
    for (const table of [
      "feature_release_audit",
      "feature_release_invitations",
      "feature_release_settings",
    ]) {
      await expect(run("SELECT * FROM beauty." + table)).rejects.toThrow(
        /permission denied/,
      );
      await expect(run("DELETE FROM beauty." + table)).rejects.toThrow(
        /permission denied/,
      );
    }
    for (const role of ["anon", "authenticated"]) {
      await expect(
        db.transaction(async (tx) => {
          await tx.exec("SET LOCAL ROLE " + role);
          await tx.query(access, [learner]);
        }),
      ).rejects.toThrow(/permission denied/);
    }
    await expect(
      run(update.replace("academy", "account-obligations")),
    ).rejects.toThrow("IMMUTABLE_FEATURE");
    await expect(run(update.replace("academy", "unknown"))).rejects.toThrow(
      "FEATURE_NOT_CONFIGURED",
    );
    await expect(run(update.replace(",1,", ",NULL,"))).rejects.toThrow(
      "REVISION_CONFLICT",
    );
  });
  it("permits only one writer for a revision and one corresponding audit entry", async () => {
    const results = await Promise.allSettled([run(update), run(update)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      String(results.find((r) => r.status === "rejected")?.reason),
    ).toContain("REVISION_CONFLICT");
    expect(await run(overview)).toMatchObject([
      {
        data: {
          audit: [
            {
              actor_auth_id: owner,
              action: "set_mode",
              current_value: { revision: 2 },
            },
          ],
        },
      },
    ]);
  });
  it.skipIf(process.env.GLOHAUS_NATIVE_DATABASE !== "1")(
    "observes a waiting writer on a separate native Postgres backend",
    async () => {
      let waitingWriter: Promise<unknown> | undefined;
      await db.transaction(async (tx) => {
        await tx.exec("SET LOCAL ROLE beauty_app");
        await tx.query(
          "SELECT set_config('app.auth_id',$1,true), set_config('app.admin_verified','true',true)",
          [owner],
        );
        await tx.query(update);
        waitingWriter = Promise.allSettled([run(update)]);
        for (let i = 0; i < 100; i++) {
          const { rows } = await db.query<{ waiting: boolean }>(
            "SELECT EXISTS (SELECT FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%beauty.owner_set_release_mode%') AS waiting",
          );
          if (rows[0].waiting) return;
          await new Promise((resolve) => setTimeout(resolve, 15));
        }
        throw Error("No blocked release writer observed");
      });
      expect(await waitingWriter).toMatchObject([
        { status: "rejected", reason: { message: "REVISION_CONFLICT" } },
      ]);
    },
  );
  it("binds invitations to identity, status, feature, expiry and revocation", async () => {
    await run(update);
    await expect(
      run(grant.replace("1 day", "91 days"), [learner]),
    ).rejects.toThrow("INVALID_INVITATION");
    await run(grant, [learner]);
    const read = (identity = "learner", sql = access) =>
      run(sql, [learner], identity, false);
    const denied = [{ access: { invited: false } }];
    expect(await read()).toMatchObject([
      { access: { mode: "invite_only", invited: true } },
    ]);
    expect(await read(owner)).toMatchObject(denied);
    expect(await read("")).toMatchObject(denied);
    expect(
      await read("learner", access.replace("academy", "academy-partnerships")),
    ).toMatchObject(denied);
    await db.exec(
      "UPDATE beauty.users SET status='suspended' WHERE auth_id='learner'",
    );
    expect(await read()).toMatchObject(denied);
    await db.exec(
      "UPDATE beauty.users SET status='active' WHERE auth_id='learner'; UPDATE beauty.feature_release_invitations SET expires_at=now()",
    );
    expect(await read()).toMatchObject(denied);
    await run(grant, [learner]);
    await run(grant.replace("false", "true"), [learner]);
    expect(await read()).toMatchObject(denied);
    const [{ page }] = (await run(
      "SELECT beauty.owner_release_audit_page() AS page",
    )) as { page: { action: string; id: number }[] }[];
    expect(page.map((row) => row.action)).toEqual([
      "revoke_invitation",
      "grant_invitation",
      "grant_invitation",
      "set_mode",
    ]);
    expect(
      await run("SELECT beauty.owner_release_audit_page($1) AS page", [
        page[1].id,
      ]),
    ).toEqual([{ page: page.slice(2) }]);
  });
});
