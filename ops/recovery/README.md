# Hosted recovery staging

The verified source preflight passed in run52845262863 with strict TLS and the official fingerprint-pinned provider CA. The Owner-added password works. This package prepares private storage access; it is NOT a complete backup/restore or migration approval.

The destination is existing isolated QA rqsyakggwmpkqzzogvll. Its proposed dedicated bucket is private, with 25MiB per encrypted object. The reservation ledger refuses more than30 full-size objects (750MiB). This bounds this bucket; verify organisation-wide remaining capacity before capture. Failed reservations are retained and stop further work safely. Automatic retention and recurring capture remain unfinished.

JOSE verifies GitHub signatures, issuer, dedicated audience, expiry, issuance and not-before, then immutable repository/owner IDs, exact main-branch workflow, recovery environment and hosted runner. No PR/reusable-workflow identities qualify. Callers cannot choose buckets, file paths, arbitrary URLs, public exposure, overwrite or deletion. Keys cannot be overwritten, and private-key access/uploads are denied before independent recoverable custody is verified.

The SQL file is QA-only and deliberately outside production migrations. It adds a private RLS schema and a fixed-scope service-only RPC to one Vault secret. Provider-managed Vault encryption must be verified separately; the native PostgreSQL fixture uses a clearly synthetic adapter. No source credentials, production data or recovery keys belong in source or CI artifacts.

Still required: actual provider bootstrap/advisors and permission tests; deployed broker rejection tests; key ceremony and independent key custody outside the web runtime; encrypted upload/read/decrypt; complete consistent DB/Auth/grants/configuration/media capture; genuine isolated restoration; comparisons; exact migration rehearsal; retention and recurring scheduling. Neither this source nor green synthetic tests activates approvals or live payments.

## Actual deployment state — 31 December 2026

QA schema and OIDC broker v2 are deployed. All11 focused hosted checks passed, and the actual authorised main-branch key ceremony succeeded (run52958839834). Vault encryption-at-rest was checked. The independent encrypted Vercel Config copy is Preview-only on the reserved deployment-disabled branch, with no deployments; the current team contains only the Owner. It intentionally remains readable for disaster recovery without deploying the branch. Keep this custody access private.

Full checksum verification requires the Owner's Vercel authenticator check. The connector's truncated readback is insufficient. Never print the key or emit an unredacted browser snapshot after verification. Do not set independent_custody_verified until full digests match. No production capture, restore or recurring schedule is claimed. The reserved branch must never be merged or deployed; application development remains on normal release branches.

## Custody and private destination verified — 31 December 2026

Owner MFA completed. The full independent Vercel value (3425 characters) was read privately and its SHA-256 matched the Vault export exactly; no key was displayed. The matching QA custody flag is now true. Actual main-branch [storage verification52962357296](https://github.com/haroonayeni99-source/glohaus/actions/runs/52962357296) passed: synthetic ciphertext uploaded to private QA Storage, downloaded, matched its checksum, decrypted with the dedicated Vault key, and rejected a corrupted copy. PR317 merged at ccc54b76e1fbd6ee77c8170555b333b4b396d5a4; the changed recovery suite passed. This resolves the previous MFA/custody/storage transport limitations.

This is NOT a production data backup or isolated production restoration. Complete DB/Auth/permissions/configuration/media coverage, actual restoration comparisons, retention/recurring scheduling and minimal approval migration rehearsal remain implementation work. Production migrations and restricted payments remain gated. No new personal action is needed for custody. A production-version, network-disabled disposable restoration runner is being tested; it never connects to existing QA or production.

## Database-only capture and restore runner

The optional manual `database` mode uses a strict-TLS read-only exported production snapshot with a matching PostgreSQL17 client. It captures the full custom database archive, role definitions without password hashes and private inventories. The tar archive is encrypted to the independently verified recipient before upload. Originals are removed before destination readback is decrypted and restored into an egress-disabled, portless disposable instance with scheduled jobs disabled. All enumerated table counts/content hashes, sequences, non-password role attributes/memberships and the existing application schema/permissions/function inventory must match. A sequence changed during capture stops acceptance for a fresh capture; production writes are never locked to force success. Errors stop the run and never expose source records or provider stderr. Nonempty Vault secrets, foreign tables or large objects fail closed pending explicit coverage.

This is database-only acceptance: external configuration, existing runtime-secret rebindings and actual external media bytes require separate recovery coverage. It does not enable migrations or recurring schedules. Archives are limited to one25MiB object for now; excess size stops safely.

The restore target keeps deliberate safety configuration (no listener, schedules off). Full database creation metadata is retained in the archive but replay does not drop/recreate the running target database: pg_cron maintains its own background connection. The restore is atomic inside the disposable database. Target encoding/ICU locale is matched to the current production configuration.
