# Production backup and recovery

The release gate is O-002 in the Owner action register. Production uses hosted Supabase PostgreSQL 17 and separate Vercel Blob media. Preserve the existing isolated QA project. Rehearse recovery in a fresh isolated instance without public ingress, workers, real payments, provider calls or mail delivery.

## Backup scope

On 20 December 2026, a read-only inventory found 166 application tables in the beauty schema, seven Supabase Auth users, and zero Supabase Storage buckets and objects. The application recorded five portfolio and two profile Blob references. Recount immediately before capture, list Vercel Blob objects through its authorised interface and verify copies match the object inventory. The SQL records cannot recover media bytes.

Use the production project's Session pooler or direct database connection with verified TLS. The production runtime role and SQL connector do not establish full backup access. Use a client version that supports the production PostgreSQL major version. Provide credentials through an approved secret store or a restricted PostgreSQL password file. Avoid shell history, command-line passwords, CI artifacts and repository files. Use a private encrypted destination under Owner control for all backup contents. Restrict temporary files from creation and remove them after verification.

Follow the [Supabase CLI backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Export custom roles, schema and data. Confirm the schema and data selectors explicitly cover project-owned objects, migration history, supported Auth rows and any current Storage metadata. Include custom triggers and grants on managed schemas using the documented export method. Record the managed extension versions and dependencies. Maintain a separate protected configuration inventory covering Auth provider settings, redirect URLs, secret references, Vercel environment scope, scheduled jobs and Blob stores. Preserve required secret material in the existing approved secret store. Never include that material in the evidence register.

Reconcile database and object capture across a consistent release window. Keep a manifest with UTC times, source environment, capture scope, tool versions, file integrity hashes and object counts. Preserve earlier verified backups until the successor restore passes.

## Restore and deployment checks

1. Restore into a fresh destination with comparable Supabase dependencies. Never restore over the current production or acceptance database. Review ownership and default grants first, and stop on the first restore error. Verify that managed Auth project credentials and callbacks cannot reach production.
2. Compare source and restored checksums for migration files, row counts for critical tables, restored constraints, sequence and extension state, role grants and forced RLS. Verify application access with least-privilege roles and verify denied cross-account access. Check that representative Blob objects open from the private restore. Use isolated test accounts and synthetic provider data for functional checks.
3. Rehearse the exact PR migrations and startup order after the restore. Confirm transactional rollback before commit. Verify the previous application revision still operates with backward-compatible additions. For a post-commit data incident, preserve writes made since backup and rehearse recovery into another isolated destination before any production recovery or cutover.
4. Record the restore time, release SHA, migration inventory, environment, pass/fail evidence and secure archive reference in COMPLETION.md. Keep secrets, object identifiers and customer data out of GitHub. The release gate stays open until this proof exists. Then use the approved restricted deployment, confirm no payment or provider activation and exercise actual production Owner sign-in.

The signed-in dashboard confirmed no scheduled backups or point-in-time recovery on the current arrangement. A complete encrypted capture and restore have yet to be verified.
