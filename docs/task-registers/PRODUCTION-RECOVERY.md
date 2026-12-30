# Production backup and recovery

The release gate is O-002 in the Owner action register. Production uses hosted Supabase PostgreSQL 17 and separate Vercel Blob media. Preserve the existing isolated QA project. Rehearse recovery in a fresh isolated instance without public ingress, workers, real payments, provider calls or mail delivery.

## Backup scope

Recount immediately before capture, list Vercel Blob objects through its authorised interface and verify copies match the object inventory. The SQL records cannot recover media bytes.

Use the production project's Session pooler or direct database connection with verified TLS. The production runtime role and SQL connector do not establish full backup access. Use a client version that supports the production PostgreSQL major version. Provide credentials through an approved secret store or a restricted PostgreSQL password file. Avoid shell history, command-line passwords, CI artifacts and repository files. Use a private encrypted destination under Owner control for all backup contents. Restrict temporary files from creation and remove them after verification.

Follow the [Supabase CLI backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Export custom roles, schema and data. Confirm the schema and data selectors explicitly cover project-owned objects, migration history, supported Auth rows and any current Storage metadata. Include custom triggers and grants on managed schemas using the documented export method. Record the managed extension versions and dependencies. Maintain a separate protected configuration inventory covering Auth provider settings, redirect URLs, secret references, Vercel environment scope, scheduled jobs and Blob stores. Preserve required secret material in the existing approved secret store. Never include that material in the evidence register.

Reconcile database and object capture across a consistent release window. Keep a manifest with UTC times, source environment, capture scope, tool versions, file integrity hashes and object counts. Preserve earlier verified backups until the successor restore passes.

## Restore and deployment checks

1. Restore into a fresh destination with comparable Supabase dependencies. Never restore over the current production or acceptance database. Review ownership and default grants first, and stop on the first restore error. Verify that managed Auth project credentials and callbacks cannot reach production.
2. Compare source and restored checksums for migration files, row counts for critical tables, restored constraints, sequence and extension state, role grants and forced RLS. Verify application access with least-privilege roles and verify denied cross-account access. Check that representative Blob objects open from the private restore. Use isolated test accounts and synthetic provider data for functional checks.
3. Rehearse the exact PR migrations and startup order after the restore. Confirm transactional rollback before commit. Verify the previous application revision still operates with backward-compatible additions. For a post-commit data incident, preserve writes made since backup and rehearse recovery into another isolated destination before any production recovery or cutover.
4. Record the restore time, release SHA, migration inventory, environment, pass/fail evidence and secure archive reference in COMPLETION.md. Keep secrets, object identifiers and customer data out of GitHub. The release gate stays open until this proof exists. Then use the approved restricted deployment, confirm no payment or provider activation and exercise actual production Owner sign-in.

The signed-in dashboard confirmed no scheduled backups or point-in-time recovery on the current arrangement. A complete encrypted capture and restore have yet to be verified.

## Active hosted route — 30 December 2026

The Owner permanently withdrew the workstation, Mac, Terminal and FileVault route. Do not assign local database administration, installation or backup commands. The historical evidence below does not override that instruction.

Use the existing reviewed GitHub Actions route and the `production-recovery` environment, restricted to `main`. The Owner has added `SUPABASE_DB_PASSWORD`; its value must remain in the secret store. The source Session-pooler template was verified in the authenticated production dashboard. Preserve `sslmode=verify-full`; a failed TLS check must be repaired using verified trust material, never bypassed.

The credential preflight is read-only and does not capture records. The encryption fixture uses synthetic bytes and an ephemeral test key. Neither proves production recoverability. The next release evidence must include a complete encrypted database/Auth/permission capture, separate actual media bytes and recoverable configuration, a private destination with independently recoverable decryption-key custody, and a fresh isolated restore with integrity and access-control checks. Do not enable recurring capture until destination access, retention and existing free allowances are verified. Do not apply production migrations until the genuine restore passes.

## 26 December 2026 · Recovery evidence for the trainer release

- This gate applies to operational schema changes, not public browsing or application intake. A restricted web runtime login, SQL result access or an empty validation copy does not provide an encrypted production export, independent destination or media archive. The dashboard and available integrations did not supply a usable capture and isolated recovery facility.
- Historical workstation route withdrawn by the Owner; use the active hosted route above. No further local commands or installation are required or authorised.
- Run [the single read-only inventory statement](../../scripts/recovery-inventory.sql) inside the source capture window and on the separate restore **before** any new migrations. Pin the same PostgreSQL major version and search path. Keep the results private. Compare all sections; investigate any missing sections or discrepancies, including access grants, policies, memberships, routine definitions and versions. Compare all table counts, actual records, Auth identities, sequences, storage, configuration, extension dependencies and migration history independently. This compact inventory covers selected counts and application metadata, not the entire recovery scope, and cannot on its own authorise production changes.
- From the repository root after its normal dependency installation: `node scripts/rehearse-recovery.mjs`. This self-contained check uses only synthetic data. It creates a disposable in-memory database, applies repository migrations, captures an in-memory example archive and reopens it in a fresh database engine. It checks the inventory, one synthetic Auth row and a deliberately changed routine permission on that disposable restore. It does **not** use production data, test hosted Supabase recovery, prove a full restore or permit a migration.
- Record a private archive handle, UTC snapshot and restore times, pre-release revision, redacted scope and pass/fail evidence for grants, role separation, counts, media integrity and a timed isolated recovery. Never attach dumps, connection strings, Auth records or customer identifiers to issues or commits. Keep production changes stopped until the real evidence has been reviewed.
