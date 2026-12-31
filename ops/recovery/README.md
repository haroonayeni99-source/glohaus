# Hosted recovery staging

The verified source preflight passed in run52845262863 with strict TLS and the official fingerprint-pinned provider CA. The Owner-added password works. This package prepares private storage access; it is NOT a complete backup/restore or migration approval.

The destination is existing isolated QA rqsyakggwmpkqzzogvll. Its proposed dedicated bucket is private, with 25MiB per encrypted object. The reservation ledger refuses more than30 full-size objects (750MiB). This bounds this bucket; verify organisation-wide remaining capacity before capture. Failed reservations are retained and stop further work safely. Automatic retention and recurring capture remain unfinished.

JOSE verifies GitHub signatures, issuer, dedicated audience, expiry, issuance and not-before, then immutable repository/owner IDs, exact main-branch workflow, recovery environment and hosted runner. No PR/reusable-workflow identities qualify. Callers cannot choose buckets, file paths, arbitrary URLs, public exposure, overwrite or deletion. Keys cannot be overwritten, and private-key access/uploads are denied before independent recoverable custody is verified.

The SQL file is QA-only and deliberately outside production migrations. It adds a private RLS schema and a fixed-scope service-only RPC to one Vault secret. Provider-managed Vault encryption must be verified separately; the native PostgreSQL fixture uses a clearly synthetic adapter. No source credentials, production data or recovery keys belong in source or CI artifacts.

Still required: actual provider bootstrap/advisors and permission tests; deployed broker rejection tests; key ceremony and independent key custody outside the web runtime; encrypted upload/read/decrypt; complete consistent DB/Auth/grants/configuration/media capture; genuine isolated restoration; comparisons; exact migration rehearsal; retention and recurring scheduling. Neither this source nor green synthetic tests activates approvals or live payments.

## Actual deployment state — 31 December 2026

QA schema and OIDC broker v2 are deployed. All11 focused hosted checks passed, and the actual authorised main-branch key ceremony succeeded (run52958839834). Vault encryption-at-rest was checked. The independent encrypted Vercel Config copy is Preview-only on the reserved deployment-disabled branch, with no deployments; the current team contains only the Owner. It intentionally remains readable for disaster recovery without deploying the branch. Keep this custody access private.

Full checksum verification requires the Owner's Vercel authenticator check. The connector's truncated readback is insufficient. Never print the key or emit an unredacted browser snapshot after verification. Do not set independent_custody_verified until full digests match. No production capture, restore or recurring schedule is claimed. The reserved branch must never be merged or deployed; application development remains on normal release branches.
