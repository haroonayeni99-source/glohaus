# GLOHAUS completion register

## Current acceptance record • 20 December 2026

## Owner visual access priority • 20 December 2026

- VIS-001 is the migration-independent Owner preview in [PR #288](https://github.com/haroonayeni99-source/glohaus/pull/288). Existing production Owner authentication and MFA gate the page. Academy course search, illustrative course details, learner bookings, trainer forms, course catalogue, management screens, partnership information and release recommendations use fictional records. Submissions, verification decisions, release edits and payments are disabled. Typecheck and focused lint passed. A local Chromium fixture exercised navigation, filtering and disabled submissions at 390, 768 and 1440 pixels with no API calls. Production registration, payment and release writes remain separate requirements.
- Temporarily deferred at the Owner's direction: extensive manual acceptance and repeat regression of unchanged features, consolidated Stripe sandbox acceptance, real calendar sync and other provider acceptance, extended performance benchmarking and final baseline certification. Keep existing automated checks and recorded results. Pending checks remain pending.
- PR #286 at c0332e85 completed all nine GitHub workflows and protected preview smoke checks. [Discover Option A](https://glohaus1-9auf7i7uj-haroon-glohaus.vercel.app/discover) may be inspected in the Vercel-protected preview. Operational Academy endpoints and imported reactions depend on the reviewed database migrations. Recovery and the operational rollout remain open.

## Priority release evidence • 20 December 2026

Use the requirement IDs below alongside the existing register. Evidence applies to the named test environment and scope. Evidence accepted at a prior revision remains valid for unchanged behaviour. Reopen the affected requirement for a material change, identified regression, changed provider requirement or insufficient evidence.

| Requirement | Status | Acceptance criteria and evidence | Environment and revision | Production and activation |
|---|---|---|---|---|
| REC-001 Production recoverability | Blocked — External Dependency | Secure manual PostgreSQL archive with Auth, grants and configuration, private media copies, and isolated restore. The read-only inventory found 166 application tables, seven Auth users, zero Supabase Storage objects and seven app Blob references. See [Production recovery](PRODUCTION-RECOVERY.md). A privileged backup connection and durable encrypted destination are still required. | Production inventory, 20 Dec 2026 | Required before the restricted release migrations |
| REL-001 Existing restricted schema | Verified and Accepted | Five scoped migrations present in isolated Supabase, recorded checksums, forced RLS and negative client grants. Prior disposable PostgreSQL tests recorded below. Acceptance applies to migration execution and the recorded security checks. | Isolated Supabase and local PostgreSQL 16, PR #286 at 46b4970c, 20 Dec 2026 | Production pending REC-001 |
| REL-002 Owner Control Centre | Implemented — Awaiting Verification | Six modes, MFA check, navigation and API restrictions, revision and invitation controls, audit and pause obligations. Local application checks passed. Authenticated hosted Owner MFA and supported background paths still need verification. | Isolated local signed fixtures, 46b4970c, 20 Dec 2026 | Private production rollout pending |
| ACA-001 Academy and partnerships | Implemented — Awaiting Verification | Lower-risk discovery, trainer review and courses, learner enrolment, capacity, partner cohort admission and withdrawal, attendance, disputes and accurate qualification labels. Local signed journeys are retained. Hosted acceptance across real isolated roles remains pending. | Isolated local signed fixtures, 46b4970c, 20 Dec 2026 | Restricted production rollout pending |
| PAY-001 Historical service capture | Verified and Accepted | Stripe confirmed a succeeded live GBP intent with £2 received on 9 October 2026. The exact PaymentIntent matched the app payment row. Its expanded Stripe charge confirms £2 captured and £2 refunded, and the application ledger records both amounts. This accepts the historical standard service capture and refund outcome. | Live Stripe read-only and production booking ledger, checked 20 Dec 2026. Historical app release SHA unavailable. | Historical production capture, no activation change |
| PAY-002 Consolidated provider acceptance | Blocked — External Dependency | The test-mode Stripe account must be available to the connector and securely configured in isolated QA for one coordinated acceptance cycle. See individual scenarios below. | Live-only connector inventory, 20 Dec 2026 | Academy live checkout restricted |
| DISC-001 Discover Option A | Implemented — Awaiting Verification | Reuse approved thumbnails and opt-in provider previews inside viewport-height slides. Verify snap, control spacing, category filtering, direct sharing and real service price. Existing public eligibility view remains authoritative. Imported reactions use private GLOHAUS records. | PR #286 at 1deb62aa and follow-up layout check. Chromium fixture evidence below. | Preview branch. Production deployment and final baseline pending |
| DISC-002 Imported content reactions | Verified and Accepted | Scoped to schema and role validation. Migration 20261220210500 passed a rolled-back hosted rehearsal with forced RLS and grants checked, and native PostgreSQL 17 synthetic tests for own read/update, another viewer's isolation and unavailable-content denial. Applied to isolated QA only with a recorded checksum. | Isolated Supabase and local PostgreSQL 17, 1deb62aa, 20 Dec 2026 | Production pending REC-001 |
| EXT-001 Calendars and provider review | Blocked — External Dependency | Hosted provider consent, availability and write acceptance, Apple read-only refresh and universal ICS device tests. Preserve proven local subscription and OAuth coverage below. Meta and TikTok approval evidence and Google Cloud permissions remain open. | Prior production and isolated evidence below | No new public provider activation |
| LEG-001 Contract and operator information | Blocked — External Dependency | Owner-confirmed publishable address, applicable ICO details and contract approval before enabling affected flows. | Existing legal notices and task register | Current notices live. New contractual rollout pending |
| DEP-001 Approved baseline | Implemented — Awaiting Verification | Record eligible restricted deployment, verify live Owner access, record migration evidence, complete Discover browser acceptance and create approved production tag. | Existing production at 0092567b. PR #286 under validation. | Final baseline pending |

### Discover validation evidence

- PR #286 at 1deb62aa passed typechecking, focused lint and 10 Discover regression tests. The full regression run before the final exact-price assertion passed 2,139 tests with four skipped. Add separate hosted acceptance for genuine approved provider media and real signed-in participants.
- Protected Vercel deployment dpl_FwCRPybVwL16c1LXWQ1wD28VA6HN for 1deb62aa was READY. /discover and /sign-in returned 200, /academy and /academies returned 404, the Owner release API returned 401, the Owner page displayed a sign-in prompt without the editor, and unsupported GET on the social reactions endpoint returned 405. Production homepage returned 200 and /academy returned 404. No production change or public activation.
- The Chromium fixture exercises light and night themes at 390, 768 and 1440 pixels. It checks slide geometry, consent-led previews, follow, like, save, share and Story playback. It uses fictional content and mocked application requests. Actual public provider availability and hosted identity still require separate evidence.
- The preview database credential expires 21 December at 16:12 UK time. Use a branch-only isolated replacement if testing continues beyond expiry. No production app or payment credential belongs in the preview bindings.

### Consolidated payment acceptance

| Requirement | Scenario | Status | Evidence or missing check |
|---|---|---|---|
| PAY-002a | Standard service full capture | Verified and Accepted | Historical capture only. See PAY-001. Include the current checkout regression in the sandbox run. |
| PAY-002b | Service deposits and outstanding balances | Blocked — External Dependency | Genuine sandbox charges and balance reconciliation. |
| PAY-002c | Cancellation, refunds and no-shows | Blocked — External Dependency | Historical capture and full refund matched between Stripe and the booking ledger. Verify current cancellation rules, payment outcomes and no-show evidence in the sandbox. |
| PAY-002d | Platform fees and professional payouts | Blocked — External Dependency | Sandbox Connect and real provider events for fee calculation, payout accounting and failure. |
| PAY-002e | Academy full and deposit bookings, remaining balance and reminders | Blocked — External Dependency | Local signed webhook simulation covers deposits/balances and deadline behaviour. Verify exact processor amounts and reminder scheduling against genuine sandbox events. |
| PAY-002f | Academy trainer settlements and commission | Blocked — External Dependency | Local 25% marketplace and 15% trainer-attributed tests retained. Verify staged earnings, settlement and reconciliation in approved sandbox accounts. |
| PAY-002g | Klarna | Blocked — External Dependency | Sandbox eligibility and provider approval evidence required. |
| PAY-002h | Webhooks, duplicate, delayed and failed payments, financial reconciliation | Blocked — External Dependency | Local signature and duplicate tests retained. Verify genuine test events, safe failure, retry and matched balances. |

## Hosted recovery and release checks

- Authenticated production dashboard inspection on 20 December confirmed the Free plan includes no scheduled project backups. Point-in-time recovery is an unpaid-for add-on and was left disabled. No verified external production backup or isolated restoration was found. The O-002 release dependency is open. No production migrations were applied.
- Revision a7a257d8 passed all nine workflows and its protected preview. Extended isolated testing verified trust settings, manual waiting-list settings, expense creation, fictional contact import and CSV export, report and analytics CSVs and a PNG booking QR. Production service billing and external processors were untouched.
- Reused preview authentication work from 9471391a, preserving current Hub navigation. Only a Preview deployment bound to the isolated Supabase URL, matching database and explicit flag may retain local sign-in and email callbacks. The verified transaction pooler is aws-0-eu-west-2.pooler.supabase.com port 6543. The PR branch now has preview-only bindings including a temporary non-inheriting database login valid until 21 December 2026 16:12 UTC. No production credentials were copied. Confirm hosted responses and authenticated Owner acceptance separately. The isolated project had no Owner account at preflight. Do not grant access to an arbitrary account. Academy approval and payment switches stay closed.
- The previous notes about missing Preview bindings describe preflight, before this configuration. Confirm the latest CI, genuine provider acceptance, approved legal identity details and verified recovery before release.

PR #286 follows d5475969. Local build and typechecking passed. The full suite passed 2,127 tests with four skipped. Production remains 0092567b until release dependencies are resolved. No production schema, provider, authentication or payment settings changed during this validation.

- All five migrations are present on the isolated Supabase project. The 20261030152209 cohort pilot already existed there with exactly the same SHA-256 as the renamed December copy. Restored the original filename to avoid replay. Applied 20261219233000, 20261219233500, 20261220000100 and 20261220000200 together with checksums and privilege assertions. Production still needs all five. Do not replay the cohort migration on isolated validation.
- All 14 related tables have forced RLS in isolated Supabase. No anonymous or authenticated execution on 25 reviewed routines. Nine Owner Only, ten Hidden and three Public defaults. Local native PostgreSQL 16.16 passed 7 release, 2 lifecycle, 4 cohort, 5 finance, 9 regulated-service and 37 professional business database tests. Regulated-service rollback fixtures now stay on one connection.
- Reproduce via bash scripts/acceptance/run.sh after a standalone Next build, with PostgreSQL 16, OpenSSL and Playwright Chromium. This disposable TLS database uses separate restricted logins and local signed identity fixtures. This tests the built server, browser, API and database together. It does not perform real Supabase login or real MFA enrolment.
- Passed all six modes, role and MFA denial, invitation grant, account isolation, revocation, stale revision and audit. Passed trainer review, approval, lower-risk course enrolment, capacity, commission, cohort admission and withdrawal, signed simulated deposit and balance notifications, invalid signature and replay, cancellation and Owner record access while paused. Corrected the Owner pause path so disputes and suspensions remain manageable.
- Issued, parsed, rotated and revoked a private iCalendar feed, including revocation during pause. All six professional sections rendered and denied hidden URLs. These checks supplement the native database tests. Real Apple device refresh, external calendar sync, production account acceptance, provider decisions and actual sandbox processing remain unverified.
- Only the live Stripe account was available. Do not use it for acceptance. Google Cloud access, TikTok permission renewal, Meta approval evidence and public legal details remain unresolved. No matching review decision was found in the connected inbox.
- Release blockers include verified production backup and recovery (O-002) and a configured isolated branch Preview (O-001). Vercel metadata showed no isolated database or Supabase binding on the current branch. Confirm the deployment target and test hosted sign-in without copying any live secrets. Keep controls disabled pending website-wide coverage and hosted acceptance. Check the latest CI before merge. The separate legal acceptance table is also absent from production and remains subject to legal approval.

## Earlier release record • 20 December 2026

This section supersedes the 19 December inventory retained below. The work is incomplete. Do not enable public access or live payments based on a passing build.

- Previous production 4ce7b9bb9438eb1aafe114b6f79f2387ecaecfbb, PR #284, deployed to glohaus1 as dpl_8o6maHmn3dm4c6HGvU6Fg8Kf7eGQ. Nine workflows and preview passed on 0070df76. Vercel reported READY. Production homepage returned 200 and the Outlook calendar endpoint returned 400 INVALID_REQUEST for a missing id. No mailbox acceptance implied.
- Recovered local 735c4522, carried the pending OAuth test correction into the main baseline and preserved development as fed6d1f8. GitHub PR #286 on feat/glohaus-release-academy-20261220 starts at c981ccc7, based on the deployed squash. Use the latest PR head for continuation. The first remote tree exactly matched local git write-tree. Reused the Academy topic catalogue and tests from #285. Do not merge overlapping drafts blindly.
- Five SQL migrations beginning with 20261219233000, 20261219233500, 20261220000100, 20261220000200 and 20261220000300 have not been applied to hosted databases. Production history last inspected through 20261215205632. No live Stripe changes, provider approvals, paid services or account invitations made.
- The subsequent full run passed 2,115 tests with four skipped. Four additional server access tests passed separately. The revised webpack production build, including the pre-render denial, passed. Rehearsed the four migrations inside a rolled-back transaction on GLOHAUS isolated validation. Verified 22 seeds and privilege metadata for application, anonymous and authenticated roles. The hosted SQL session denied SET ROLE beauty_app. Do not elevate it. Verify through a genuine application session before release. No hosted changes persisted.
- Local regression run before the final edits passed 2,094 tests with four skipped. Focused payment tests passed after adding overdue cancellation and review, as did four server access tests. Local production build passed after correcting the booking QR route signature. Local Chromium wrapper lacks its binary. GitHub browser checks for multi-calendar selection, integration guides, loading, analytics, legal notices and critical journeys passed on c981ccc7. Repeat on the current revision.
- First Vercel preview returned 404 for Academy acquisition API and 503 for protected Owner/booking APIs. This does not prove authenticated access. A streamed hidden Academy page returned 200, so the proxy now blocks it before rendering. Verified 404 for both page and API in the 14dcd772 preview. All ten workflows passed on that revision.

- Merged the relevant code from drafts #200 (private graduate cohorts, permission evidence and removal) and #211 (partnership information linked to contact) into this branch only. New cohort admissions require partnership release. #193 is referral infrastructure and #194 is Founding notifications, both deferred. Do not merge the old drafts over this work.
- The first four migrations also passed an isolated Supabase rollback test using fictional learner and trainer records with a £100 course, £20 simulated receipt and £80 outstanding balance. No Stripe call. The combined five-migration hosted rehearsal request expired, so cohort validation remains local. Recheck recoverability and permissions before any persistent rollout.
- PR #287 merged after all nine workflows passed. All 19 calendar files match the broader draft. Production is 0092567b66391a751414aa3ee3f15b9ca98932d6, Vercel dpl_6jdEx5XCAgh2ZCTfqFxjaoMHJX5s READY. Homepage and Connections returned 200, both calendar lists rejected missing IDs with 400. Signed-in Connections showed the revised busy-calendar instructions. Public Google and Microsoft connections remain disabled. No real mailbox or device acceptance is implied.
- Draft code fdc3f191 (local 8f6c1136) passed the production build, all ten GitHub workflows and Vercel preview. A full local run passed 2,127 tests with four skipped. The updated cohort API file passed all four tests including permission withdrawal during a pause. Vercel preview dpl_2pkfXpMh95MxeQScfyMAqUEUEV15 returned 404 for /academy, /academies and /api/v1/academy. The Owner API returned 503 in the preview environment. It still needs a configured isolated app login and successful role-based tests.
- Signed-in production observations before the second deployment: Instagram connected, last sync 6 December. TikTok permissions need reconnection, last sync 22 November. No app-review result inferred. Google Cloud credentials page denied access with 403 twice. Apple subscription issuance unavailable on this profile. Repeat visits to Finances and Clients took approximately 0.38 seconds each to show headings, not a cold-load benchmark.
- Supabase production advisors: public site status boolean is intentionally readable by visitors and signed-in users per 0094. Leaked-password protection remains disabled. Confirm plan availability without incurring costs. Review 13 RLS tables without policies before changing grants, 51 foreign key indexing suggestions, 85 unused indexes and nine overlapping policy findings. Do not remove indexes or weaken RLS based solely on advisory counts.

| Area | Implemented in draft #286 | Outstanding before release |
|---|---|---|
| Owner controls | 22 default records, six modes, Owner settings and revisions, expiring invitations, paginated audit, configuration and readiness text, MFA and account checks | Exercise the editor and concurrent writes on a fully migrated isolated deployment. Check all navigation, stale tabs, direct routes, mixed APIs, service checkout, background jobs and reconciliation. Keep OWNER_RELEASE_CONTROLS_ENABLED off until complete. |
| Enforcement | Request proxy, shared links, discovery, booking and product acquisition, provider selection, imports, social publishing, business subfeatures and sync checks. Separate records and cancellation paths. | Verify full route coverage including non-shared links, nested business tools, paid checkout retries, social publication workers, waiting-list automation, token feeds and approval precedence. Ensure owner previews cannot create external side effects. |
| Academy | Seven categories, 21 reference topics, trainer and partner applications, review, drafts and publication, capacity and conflict checks, learner bookings, agreement versions, attendance, reviews, cancellation and cases | Test all three interfaces across accounts. Verify onboarding evidence, syllabus restrictions, qualification claims, learner and trainer agreements, partner programme linkage and permission withdrawal and private cohort access. Only attendance and accreditation labels currently implemented. No practical high-risk release. |
| Academy finance | Test-only sessions, gated Klarna, deposit and balance ledger, 24-hour deadline, reminders, expired holds, overdue cancellation with refund review, 25% platform and 15% trainer snapshots, settlement and dispute controls | Test with authorised Stripe sandbox, including webhooks, duplicate and delayed payments, refunds, provider disputes, independent trainer onboarding, payouts and reconciliation. Complete retention terms and provider approvals. No automatic deposit forfeiture. Production processing deliberately unavailable. |
| Body art | Professional specialty migration, studio and adult verification, insurance, licensing and hygiene checks with restricted category gates | Validate existing studio data, registration evidence and end-to-end enforcement. Keep both restricted until separately approved. |
| Calendars | Gated Outlook selection deployed separately. Production code supports one export target plus up to four additional busy calendars on Google and Outlook. | Confirm Google Cloud access, OAuth and publisher requirements. Run genuine Google, Outlook/Hotmail and Microsoft 365 consent, busy conflicts, write, reschedule, cancellation, time change, disconnect and reconnect checks. Validate Apple read-only and universal ICS refresh, token rotation, revocation and import in real clients. |
| Existing business tools | Separate release IDs and route guards for all six features, booking QR build correction | Finish account acceptance for no-shows, sharing, CRM, waiting, finance and analytics. Confirm protected existing services remain usable during pauses. |
| Social, legal and performance | Added controls on new social posts, publication, connections and automatic sync. Preserved approval gates and current designs. | Verify actual Meta and TikTok review decisions, provider acceptance, operator contact address, ICO details and contractual sign-off. Measure mobile and desktop loading, including wallet navigation, under authenticated conditions. |
| Deployment | PR #286 is a draft. No release flag enabled. | Check latest CI and Vercel, rehearse migrations and rollback against isolated production-like schema, run security and browser acceptance, deploy eligible changes and verify production requests and logs. |

## Historical inventory • 19 December 2026

Checkpoint: 19 December 2026. This is the active register for the current completion order; older registers remain historical evidence. A local commit, mock test or interface is not completion. Public release restrictions remain unchanged. No real charges, paid services or live payment settings may be changed.

## Exact continuation state

- Local branch feat/owner-release-controls contains release policy (25a6f13b) and Owner-only readiness catalogue (654617fe), based on the existing calendar local branch; do not merge this branch without reconciling PR #284 and main.
- PR #284 latest remote head 0070df7655e3ec0571d89f8b8cb564bed278478c. Earlier CI failed only an OAuth scope expectation; corrected and focused 20-test file passed. Latest full CI/deployment must be retrieved, not assumed.
- tests/business-tools.test.ts local modification matches the prior remote correction. Preserve it; do not discard or duplicate it as new release-control work.
- Prepared migration 20261219233000_owner_release_controls.sql is NOT applied. Owner settings, invitation records and append-only audit storage; read/mode-change SQL functions; optimistic revision checking and atomic audit writes. API is preparatory with writes OFF unless OWNER_RELEASE_CONTROLS_ENABLED is true. Do not set that flag before enforcement and database validation.
- Existing 19 release-policy tests passed; previous page/catalogue typecheck passed. Re-run current typecheck and validate SQL against full migrations, native PostgreSQL owner/MFA/RLS isolation and concurrency before any deployment.
- Microsoft client credential exists in Entra and sensitive Production Vercel variable; expiry 17 June 2027. Daily monitor enabled; rotation preparation 3 May 2027. Never capture secret values. No successful live OAuth/sync claim.

## Requirements and next actions

| Area | Requirement | Evidence/status | Next action |
|---|---|---|---|
| Release controls | Six modes | Pure evaluator implemented, 19 tests | Integrate after ordinary authorisation |
| Release controls | Owner interface | Read-only readiness page only | Add actual save/status/revision/error recovery and Owner navigation |
| Release controls | Persistent settings | Migration/API prepared, unapplied | Validate schema/function privileges and full migrations |
| Release controls | Invitations | Storage prepared only | Owner grant/revoke/expiry API, audit and account-bound evaluation |
| Release controls | Audit logs | Atomic mode-change inserts prepared | Native tests; UI pagination; invitation logs; no update/delete grants |
| Release controls | Navigation/direct URLs | Not integrated | Map every route; public announcements must not expose private data |
| Release controls | APIs/payments | Not integrated | Server-side acquisition checks, normal auth and mandatory gates retained |
| Release controls | Background workers | Not integrated | Evaluate each job; protect settlements/refunds and obligations |
| Release controls | Readiness for every feature | Preliminary 14-group catalogue | Audit routes, APIs, jobs and old PRs individually; record verified blockers |
| Release controls | Mandatory gate precedence | Policy foundation only | Prove UI/DB cannot override legal/provider/acceptance/security gates |
| Academy | Existing work recovery | References #193/#194/#200/#211 found | Inspect all exact heads/diffs/schema before creating duplicate functionality |
| Academy | Training marketplace and partnerships | Not yet audited to completion | Reuse valid existing modules; restrict unfinished routes and APIs |
| Academy | Trainer registration and verification | Outstanding audit | Identity, qualifications, insurance, verification and isolation |
| Academy | Courses and lower-risk categories | Outstanding | Course CRUD, schedules, capacities, eligible categories; higher-risk training deferred |
| Academy | Qualification classifications | Outstanding | Distinguish attendance from accredited qualifications; no invented accreditation |
| Academy | Learner discovery/enrolment | Outstanding | Availability, conflict prevention, confirmation and account access |
| Academy | Agreements | Outstanding | Trainer/learner drafts aligned with actual functionality; legal approval before activation |
| Academy | Attendance/reviews/refunds/disputes | Outstanding | Audit and implement complete permission-checked lifecycle |
| Academy payments | Full payment | Outstanding | Reuse Stripe infrastructure; test mode only, no real charges |
| Academy payments | Klarna | Approval/eligibility external; technical audit pending | Check existing supported payment methods; no unsupported availability claims |
| Academy payments | Deposits/balance 24h before start | Outstanding | Durable due dates, timezone handling, reminders, idempotent settlement |
| Academy payments | Cancellation/deposit retention | Legal approval needed; development remains | No blanket forfeiture or alteration of live booking policies |
| Academy payments | 25% platform/15% trainer source | Authorised for Academy only, undeveloped | Reliable source attribution; immutable financial snapshots; do not alter service commissions |
| Academy payments | Reconciliation/controlled payouts | Outstanding | Separate pending/settled figures, refund/dispute reserves, controlled release |
| Specialties | Tattoo artistry/body piercing | Outstanding audit | Inspect taxonomy, eligibility, licensing/insurance/safety controls; restrict until verified |
| Google | Calendar selection/availability/export | Existing single target | Separate availability multi-selection still outstanding |
| Google | Cloud/API/OAuth/verification | Console HTTP 403 previously confirmed | Restore authorised access without bypass; verify existing project/client |
| Google | Live lifecycle/security acceptance | Outstanding | Consent, create/reschedule/cancel, conflict, DST, retries/revocation, isolation |
| Microsoft | Outlook/Hotmail/365 selection | PR #284 draft, not yet deployed | Verify latest CI and event-account isolation, then safe gated release |
| Microsoft | Provider configuration | Callback/delegated scopes/client credentials present | Confirm deployed binding, publisher requirements and genuine consent |
| Microsoft | Live sync and availability | Outstanding | Test consumer/business mailboxes without mail/contact permissions |
| Apple | Personalised read-only feeds/revoke/regenerate | Existing implementation/tests | Real iPhone/iPad/Mac acceptance; no Apple passwords or two-way claim |
| Universal ICS | Secure subscriptions/import/download | Existing implementation/tests | Genuine compatible-client tests, revocation, privacy, updates/cancellations |
| Calendars | Tutorials/status/reconnect | Existing guides | Audit against final UI, multi-calendar choices, last success and recovery |
| Six business features | Implementation/release acceptance | Prior gated implementation | Confirm requirement-level evidence; public activation stays closed |
| Instagram | Existing app/import architecture | Review pending at last verified check | Preserve application/scopes; check review without resubmitting unnecessarily |
| TikTok | Existing app/privacy fix | In review at last verified check | Preserve app/credentials; approval and real acceptance required |
| Legal | Operator/address/ICO/contracts | Sole trader confirmed; public address/ICO unresolved | Do not publish private address; final contractual approval still needed |
| Loading/performance | Approved four behaviours | Prior implementation | Resolve only verified regressions; measure genuine timings |
| Security | Account isolation/permissions/secrets | Existing controls | Full regression plus native DB tests for new schema/functions |
| Deployment | CI, migrations, rollback, production verification | Current additions undeployed | Exact-head checks; reviewed safe migrations; gated release; observe logs |

## Mandatory external dependencies versus unblocked work

External: provider consent/identity/publisher approvals, Google Console access, final legal public address/contract approvals, Klarna eligibility, physical-device/provider acceptance where access is unavailable. These do not block coding, isolated tests, route inventory, API enforcement, Academy implementation or release-control development.

## Resume order

1. Verify current main and PR #284 exact-head CI; reconcile the release branch without losing previous fixes.
2. Validate release migration using all repository migrations and native PostgreSQL. Implement invitations and auditable actions.
3. Complete functional Owner UI, server-side route/API/worker enforcement, obligation-preserving pause behaviour and explicit mandatory-gate precedence. Keep writes disabled until fully integrated.
4. Recover Academy PRs/modules; implement the approved lower-risk marketplace/payment lifecycle behind release gates. Do not invent legal approval.
5. Continue each calendar/provider and remaining platform audit independently. Test, deploy and verify eligible completed work; leave unresolved provider features restricted.
6. Record exact commits, checks, migrations and production references here. Do not label this register or a readiness page as completed functionality.

## Continuation after 1438bc72

Implemented Owner settings UI (load/reload, mode/reason, revision errors, invitation grant/revoke controls and audit display) plus invitation API and audited SQL grant/revoke function with active-account validation and maximum 90-day expiry. All remain gated OFF and undeployed; invitation evaluation and website-wide enforcement are still outstanding. Isolated PGlite migration smoke passed owner denial, stale revision rejection, grant/revoke and atomic audit count. This was a minimal isolated harness, not full migrations/native PostgreSQL RLS proof. Typechecking passed. Scoped lint identified effect/purity issues, corrected before the final rerun. Preserve the existing tests/business-tools.test.ts unrelated calendar correction. Next: reconcile remote/main, run native complete-schema tests, enforce invitation expiry/account bindings, integrate route/API/worker boundaries, complete remaining business/Academy work. No external blocker excuses these unimplemented requirements.
