# Hosted recovery investigation — 27 December 2026

The Owner has withdrawn local database administration, FileVault/tool installation and Terminal execution. Do not send further local setup instructions. The privileged password reset is confirmed, but its value is not available to the agent and must never be requested in chat. Existing migration and live-payment safeguards remain in force.

## Verified provider/account findings

| Route | Evidence | Exact remaining limitation | Current decision |
|---|---|---|---|
| Supabase managed daily backups / PITR | Connected organisation reports `free` / `tier_free`. Provider documentation includes scheduled backups on Pro/Team/Enterprise and recommends manual exports on Free. Prior dashboard observation showed no backup. | A paid plan/add-on would need financial approval. No managed backup, archive or isolated restore has been verified. Database backup alone would not recover separate media bytes. | No purchase or production restore attempted. |
| Existing Vercel hosted execution | Existing team reports Pro. Project session and named-sandbox lists both returned empty. Sandbox API tools support private hosted execution and network policies. | Compute and storage usage on Pro can be billable. Included capacity/spending controls were not established. More importantly, no secure backup-capable database secret binding is available to these tools; the saved/reset password cannot be read from a connection template. | Did not create a new metered sandbox or copy production data. |
| Existing Vercel Blob destination | Previously recorded preview-validation store exists, active billing state, no quota exceeded, connected to glohaus1 Preview with sensitive environment variables. | The returned metadata did not independently include access mode, remaining included byte capacity or an independent encryption-key destination. It is a QA store, not a verified production archive location. Storage availability is not credential delivery or restore evidence. | No production archives placed in QA. No new store created. |
| GitHub-hosted recovery job | Standard GitHub-hosted runners are free for public repositories under provider terms. Existing repository CI is available. Reviewed workflows contain synthetic/isolated database bindings. | Current GitHub connector cannot inspect/provision Actions secret values or supply the new privileged password. No verified authorised recovery secret binding was found in reviewed workflow source. Public logs/artifacts must never receive plaintext production data. | A potential execution route, not a configured autonomous recovery system. No production export launched. |
| Other connected storage / execution | Plugin-directory search included installed Supabase and unrelated uninstalled hosting/storage providers. | No discovered installed tool supplied a complete provider archive stream, privileged secret injection and isolated production recovery. New provider accounts, permissions or payment plans are not assumed. | No speculative plugin installation or provider change requested. |

The Supabase SQL connector can query production as an authorised management identity but does not expose a supported `pg_dump` archive stream or a reusable wire-protocol credential. Exporting selected query results, reconstructing database definitions manually, snapshotting an empty environment or restoring a synthetic fixture does not meet the complete encrypted backup requirement. The exposed `restore_project(project_id)` signature does not select an archive and separate recovery destination; it was not used as a production restore experiment.

## Exact blocker

A fully autonomous recovery route has **not been verified** with the current tools and permissions. The missing pieces are (1) secure delivery of a backup-capable database authentication binding to an authorised hosted runner, (2) a verified private encrypted archive destination with recoverable key custody and approved costs, and (3) a fresh isolated restore with database, Auth, grants, configuration and actual media verification. A free runner by itself does not supply those pieces.

No further local work is assigned to the Owner. If a future route genuinely requires personal provider authentication or a paid upgrade, prepare the precise route/cost and consolidate the unavoidable action; do not ask for a password, dump, recovery key or general access in chat. Do not purchase services simply to remove this blocker.

## Independent work

This blocks production migrations, not source development, disposable database tests, permission mapping, invitations, Academy integration, failure handling or migration-independent eligible deployment. The completion register must keep unfinished coding separate from this external dependency. Existing public browsing/application releases and accepted evidence stay intact.

Official sources checked:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/clone-project
- https://vercel.com/docs/sandbox/pricing
- https://vercel.com/docs/vercel-blob/using-blob-sdk
- https://docs.github.com/en/billing/concepts/product-billing/github-actions

No complete production capture or isolated restoration has occurred in this investigation.

## Additional existing-runner preflight — 27 December 2026

A genuinely different route was checked: using the already available hosted coding executor as a capture runner, without provisioning a paid sandbox or involving the Mac. The production provider reports `ACTIVE_HEALTHY`, PostgreSQL 17, London region. In this executor, both the actual direct database hostname and the London session-pooler hostnames failed DNS resolution (`Temporary failure in name resolution`) before authentication; native PostgreSQL client tools are absent. No production credential, temporary database role, export or archive was created. Installing a free client would not resolve the demonstrated network/access limitation.

This does not prove every hosted runner is impossible. It does establish that this existing executor has not supplied the missing native database transport. A usable authorised runner/network, secure credential binding and verified private encrypted destination/key custody are still needed before genuine isolated recovery can run. No new local setup request or financial commitment was introduced.
