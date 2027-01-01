# Hosted recovery investigation — 27 December 2026

## Recovery implementation checkpoint — 1 January 2027

PRs317–320 are merged. Full independent key checksum was verified after Owner MFA; the matching QA custody flag is true. Actual private synthetic storage upload/download/checksum/Vault decryption/corruption rejection passed in run52962357296. The production-version network-isolated custom-archive restore fixture passed in run52964662160, including table contents, RLS/grants, sequences and non-password role attributes/memberships. Registry throttling has a fixed same-version provider mirror; the cron-connected database is restored atomically without dropping it.

Actual production database verification run52964919514 FAILED during consistent source capture. This is not a successful database archive or isolated production restoration. PR320 adds stage-only and validated SQLSTATE diagnostics without publishing private provider errors; follow-up actual run53089574241 was started on main4f7e57b449ebd533aea6ed1bc65fb419d3b9985d. Inspect its result before any further recovery claim. Production migrations remain prohibited.

Media is a separate unfinished capture requirement: the authenticated Vercel dashboard identified the actual production private store glohaus-media, with9 objects /113529123 bytes and an existing sealed production binding. This supersedes earlier preview-only store findings. Database references are not media bytes. Complete encrypted media capture/restore, protected configuration/secret-reference recovery, safe retention and recurring scheduling remain implementation work, not all external blockers. No subscription or additional paid resource was purchased.

Operational approvals remain NOT activated: production has no application_decisions ledger. The existing Luxe reference remains an open independent-trainer application; no decision or duplicate was manufactured. Minimal approval/access migration isolation/rehearsal and genuine saved decision, permission, notification and audit acceptance remain outstanding. Existing public home, Academy and partnership browsing returned200; unauthenticated Owner applications displayed sign-in without private application content. Last checked production deployment of the recovery-engine source was READY at e40661f43dad96566117a32c7a4e200fa7667508; this is infrastructure delivery, not Academy activation.

Calendar/TikTok public switches remain restricted pending genuine provider/account journeys. Production TikTok credentials already exist; no new storage consent is required. Apple remains one-way ICS rather than two-way synchronisation. Meta was not resubmitted; its required genuine captioned end-to-end recording remains outstanding. The Vercel key MFA dependency is resolved; no new routine user setup is assigned.


## Custody and private destination verified — 31 December 2026

Owner MFA completed. The full independent Vercel value (3425 characters) was read privately and its SHA-256 matched the Vault export exactly; no key was displayed. The matching QA custody flag is now true. Actual main-branch [storage verification52962357296](https://github.com/haroonayeni99-source/glohaus/actions/runs/52962357296) passed: synthetic ciphertext uploaded to private QA Storage, downloaded, matched its checksum, decrypted with the dedicated Vault key, and rejected a corrupted copy. PR317 merged at ccc54b76e1fbd6ee77c8170555b333b4b396d5a4; the changed recovery suite passed. This resolves the previous MFA/custody/storage transport limitations.

This is NOT a production data backup or isolated production restoration. Complete DB/Auth/permissions/configuration/media coverage, actual restoration comparisons, retention/recurring scheduling and minimal approval migration rehearsal remain implementation work. Production migrations and restricted payments remain gated. No new personal action is needed for custody. A production-version, network-disabled disposable restoration runner is being tested; it never connects to existing QA or production.


## Verified recovery custody checkpoint — 31 December 2026

This section supersedes earlier pending-source/empty-QA findings below. PRs313–315 merged; application production is READY at f46428bec902b71e29778ef5b94e7c7dbbc4008e (dpl_GMhL5AsrgpZS9QihWeeH2T2D1Fqf). Existing public browsing/applications are preserved. No operational approval, payment or public social/calendar switch was activated.

The Owner explicitly approved the dedicated GitHub workflow key setup, QA Vault, independent encrypted Vercel copy on a never-deployed branch and private encrypted QA archive destination. Do not ask for that same approval again unless the scope materially changes.

- Actual main-branch [key setup52958839834](https://github.com/haroonayeni99-source/glohaus/actions/runs/52958839834) SUCCEEDED. The dedicated key exists in provider Vault; an actual read-only comparison confirms ciphertext differs from its decrypted value. No key value was printed, committed or attached.
- The OIDC provenance defect was fixed without accepting other workflows: explicit self-workflow provenance requires the exact permitted workflow ref and matching signed workflow SHA. All issuer/audience/time/repository/owner/main/environment/hosted-runner checks remain. [Changed-policy fixture52958549572](https://github.com/haroonayeni99-source/glohaus/actions/runs/52958549572) passed11/11, skipped0.
- Independent Vercel copy GLOHAUS_RECOVERY_PRIVATE_KEY_V1 exists as encrypted/readable Config, Preview-only on recovery-key-custody-never-deploy, outside the production runtime. This is not a sealed Secret: it must remain recoverable without deploying code. The team currently has one member, the Owner; the dashboard requires authenticator verification to reveal it. No project-access permission was broadened.
- The reserved branch b701fcda5f507486a3f047b996879f8b509762bc disables automatic deployments, ignores builds and fails install/build commands. It must NEVER be deployed or merged. Vercel twice confirmed0 deployments for that branch. There is no key in Git.
- Full independent-copy checksum readback is NOT verified: the connector truncates the long value; the actual Owner dashboard stopped at Verify to Reveal Environment Variable and requires the Owner's six-digit Vercel authenticator code. Keep independent_custody_verified=false until a full checksum match. Do not bypass MFA, treat a truncated prefix as proof, or display the key in a browser snapshot/report.
- Source capture, a real isolated restore and recurring backups have NOT occurred. The production migration and new-live-payment gates remain intact. No paid resource or local Mac task was introduced.

Technical work still outstanding: full consistent DB/Auth/permissions/configuration/private-media capture and validation; isolated restore/comparisons; retention and recurring scheduling; minimal approval/access migration rehearsal and production activation; genuine saved decision/access/notification/audit acceptance. These are not all external dependencies. The pinned CLI2.81.3 synthetic dry-run recognises PGPASSWORD but does not emit TLS verification settings into its dump script: do not run it unmodified for production capture. Preserve verified TLS in the hosted client path.

Consolidated personal dependencies: current Vercel authenticator check for full key-copy readback; genuine GLOHAUS Owner/professional sign-in and provider consent for live protected/calendar/TikTok journeys; Meta's explicitly required new captioned recording. Production TikTok credentials already exist; do not ask to store them again. The updated Meta packet is prepared but not resubmitted.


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

## Provider-managed decision package — 29 December 2026

Official provider documentation was rechecked specifically to prepare a concrete financial option, not to repeat the failed local route. Supabase Pro starts at USD25/month with the first project included; additional projects start at USD10/month, with usage/resource charges possible. Upgrading applies at organisation level, so the existing QA project and a new recovery clone can affect the total. This is not a fixed quote or approved expenditure. Keep spend caps; do not enable PITR (separate paid add-on) by default.

The documented managed route is: organisation Billing/Subscription → review Pro upgrade quote; after explicit financial approval/payment completion, production project Database → Backups → wait for an actual physical daily backup → Restore to a New Project → inspect the exact mirrored-resource cost quote before creating anything. Never select an in-place production restore. Current Postgres17 is newer than the documented physical-backup version floor, but actual backup availability must be verified in the account.

The clone includes database schema/data/roles and Auth user data. It does NOT clone object bytes, Auth provider/API settings, Edge Functions or all integration/configuration settings. It is a candidate database recovery route, not complete GLOHAUS disaster recovery. Separate private media capture, recoverable encryption-key custody, isolated safe runtime configuration and restored access/media checks remain required. The clone must have outbound mail, payment, OAuth callback and scheduled-job effects disabled before any application acceptance. Provider-managed restoration does not require the Owner to install tools or administer a local database; specialist assistance is not intrinsically required for the dashboard clone, but unresolved account-specific configuration may require provider support. The agent still owns the integration/verification work.

No subscription, clone, add-on or storage purchase was made. A paid plan alone must not be described as resolving the whole release gate.

References: https://supabase.com/pricing ; https://supabase.com/docs/guides/platform/clone-project ; https://supabase.com/docs/guides/platform/backups

Account-specific read-only cost check on29December: the connected cost tool returned `{type: project, recurrence: monthly, amount: 0}` for a new ordinary project in the existing Free organisation. This is not a paid-plan or physical-backup clone quote and does not supply archive capture, secure transport or recovery verification. No confirmation ID was requested and no project was created. The paid restore UI quote must still be reviewed separately before any spending approval.

### Observed personal authentication dependency — 29 December

The existing Supabase backup dashboard session expired. Following the dashboard's LAST USED GitHub sign-in method reached GitHub's mandatory enrolment page for haroonayeni99-source: "Two-factor authentication (2FA) is required" and "You may no longer delay this requirement". This blocks access to the account-specific managed backup/upgrade quote, not the existing GitHub connector used for source pushes. No new authenticator, recovery codes, password or paid plan was created by the agent. Personal completion of GitHub2FA enrolment is required; preserve recovery codes privately. Return through the existing Supabase sign-in flow afterward. Do not approve a subscription or new project as part of this authentication step.

## Actual Marketplace quote inspected — 29 December

The GitHub security step is complete and Supabase dashboard access works again. The production organisation is confirmed Free and managed through Vercel Marketplace in team glo-haus (Hobby), distinct from the existing haroon-glohaus production-hosting team. Billing changes must use the existing integration settings, not a guessed Supabase self-serve checkout.

Read-only plan selection at https://vercel.com/glo-haus/~/integrations/supabase/icfg_loAHTafC1SFwfGe0srESS2ej/settings produced the unsubmitted quote: Total Costs (excluding overages) USD35/month = Pro25 + isolated-validation Micro10 + production Micro10 - compute credits10. There is no payment method configured for this integration. Pro selection applies to both connected databases. The Continue button was NOT pressed, no billing plan changed, and no payment method was added. Spend cap remains enabled according to Supabase billing.

A separate restored project will have an additional compute/disk quote; advertised additional Micro projects start at USD10/month, usage prorated by runtime, and the exact clone quote cannot be confirmed before the paid backup exists. Do not call USD35 an all-inclusive recovery bill or claim the clone/media/configuration verification is complete. No PITR or unrelated add-on is requested.

Current personal dependency is financial approval and secure payment-method entry, rather than further GitHub2FA enrolment. Existing project backups remain unavailable on Free. Provider-managed backup/isolated clone is a candidate DB route; private media/configuration recovery and genuine verification remain agent work and still block migrations.

## Supported alternatives recheck — final launch continuation29December

The current Supabase documentation search again confirms Free native CLI exports rather than managed downloadable daily backups. Modern physical backups cannot be treated as an available logical export stream; legacy logical downloads are not a free-tier substitute. No new complete autonomous free route was established. Pausing or deleting existing projects to manipulate backup/billing behavior is not an acceptable recovery experiment; no such action occurred. A cheaper organisation layout would need separate account/resource and charge verification, and must not sacrifice the existing isolated validation environment. Existing secure runner credential/archive limitations remain unchanged.

Reference checked: https://supabase.com/docs/guides/platform/backups . No local Mac work is reassigned.

## Explicit GitHub Actions method review — 30 December 2026

Official source inspected: https://supabase.com/docs/guides/deployment/ci/backups . This is a supported hosted CLI execution route without a Supabase Pro subscription or personal-computer installation. Use the Session pooler for GitHub IPv4 runners; a paid IPv4 add-on is not necessary for that route. The example's auto-commit of plaintext roles/schema/data is explicitly unsuitable here and must not be copied. PR-triggered production capture is also inappropriate: use a reviewed manual job initially, no untrusted checkout or PR code, contents:read, no credential persistence, restrictive temporary permissions and no raw logs/artifacts.

The earlier limitations are narrowed, not erased: hosted runner execution and disposable Supabase-on-runner restore are documented; secure source authentication, archive destination/key custody and complete non-database coverage still have to be bound and tested. Existing app runtime DATABASE_URL is not a substitute for the privileged Session-pooler backup principal. The Owner confirmed saving the reset privileged password privately; neither connector nor repository source supplies it. GitHub connector cannot provision Actions secret values. Personal secure entry through GitHub Settings → Secrets and variables → Actions is required; never paste the URL/password in chat. No further reset is requested.

Concrete secure candidate: reviewed manual GitHub-hosted capture with a production backup credential in a protected recovery environment; separate roles/schema/data using the provider's current CLI; client-side age encryption to an Owner-held recovery identity; encrypted archive only in an explicitly approved private destination within verified existing quota; fresh matching-major disposable Supabase restore on the runner with outbound mail/provider/payment/jobs prevented; ON_ERROR_STOP single-transaction load; independent source/restore integrity, role/grant/RLS/Auth and private media checks. No production dump is committed to GitHub. Restore/decrypt key custody must be independent of the archive and recoverable by the Owner. Recurring execution stays disabled until a genuine full recovery passes and quota/retention are verified. An ephemeral runner database avoids purchasing a hosted restore project, but is not itself proof of full recovery.

Logical dumps do not carry object bytes, Auth/API settings, integrations or encryption root keys. Existing Vercel Blob media and configuration require separate protected capture and restore. See https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore . Do not treat the example restore step or a green dump job as complete GLOHAUS recoverability. No production capture, encryption-key creation, archive upload, restoration, recurring job, spending or migration occurred in this investigation. No paid plan is requested while this candidate remains under preparation.

### Secure credential handoff prepared — 30 December 2026

Authenticated GitHub settings confirmed no repository Actions secrets. Created an empty production-recovery environment (ID32701690417), saved a selected-branches rule allowing only the main branch and zero tags, and verified the saved success state. No existing environment was modified. Prepared an environment secret named SUPABASE_DB_PASSWORD with Value empty; it was not submitted. The Owner needs only to enter the already-saved database password into that GitHub Value field and save it, never chat. Session-pooler/TLS construction remains agent work; no local commands or full connection-string construction are assigned to the Owner. This enables reviewed main-branch recovery jobs to use the privileged password, so this is a specific security-sensitive credential binding, not a routine sign-in. No workflow references this new environment yet, no backup has run, and archive/key custody, quotas, non-database capture and isolated restoration remain unverified.

## Hosted recovery execution evidence — 30 December 2026

- GitHub environment metadata confirmed the Owner-supplied `SUPABASE_DB_PASSWORD` is present; the value was never revealed. Main-only environment restriction remains in place.
- PR #308 merged the manually dispatched, read-only credential preflight. Run [52841258594](https://github.com/haroonayeni99-source/glohaus/actions/runs/52841258594) failed at the connection/TLS stage after the official PostgreSQL client image pulled successfully. Private provider stderr was discarded by design. That result alone does not establish a wrong password and does not justify another reset.
- PR #309 merged recipient-fingerprint-checked encryption, restrictive file permissions, cleanup and refusal to overwrite output. Secret-free hosted [encryption fixture 52839708291](https://github.com/haroonayeni99-source/glohaus/actions/runs/52839708291) passed a synthetic round trip, wrong-recipient rejection and existing-output protection. No real recovery key, production archive or restore was created by this fixture.
- PR #310 adds fixed connection-failure categories without publishing raw errors. Shell/YAML checks and six synthetic diagnostic cases passed locally, including secret suppression and temporary cleanup. PR #310 merged after Verify GLOHAUS and Verify foundation passed. The actual main-branch [run 52844388080](https://github.com/haroonayeni99-source/glohaus/actions/runs/52844388080) returned only `TLS_VERIFICATION_FAILED`, establishing TLS as the current connection blocker; it does not establish a rejected password. The follow-up explicitly binds the trusted runner CA bundle read-only into the client container, retains verified hostname/TLS, and refuses to connect if the trusted bundle is absent. Retest remains required.
- Existing isolated QA Storage was read-only checked: zero buckets and objects at inspection. Its free quota is a candidate encrypted archive destination, not a configured archive. No private bucket, archive transfer credential, independently recoverable production decryption key or recurring schedule exists yet. Preserve the QA database; never load production records into the QA application.
- The current production catalogue lacks `application_decisions`, `application_accounts`, `academy_trainers` and `owner_decide_application`. Existing support status/comments cannot safely implement approvals or grant trainer access. Actual approval/access activation requires the reviewed schema, genuine recovery acceptance, migration rehearsal and authenticated production decision/access/notification/audit checks. Public application discovery remains separate.

No paid resources, raw artifacts, production exports, production migrations, applicant decisions, financial terms or payment activation were introduced by this work. Full recovery and operational approvals remain incomplete.
