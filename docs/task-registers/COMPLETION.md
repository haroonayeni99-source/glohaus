# Consolidated GLOHAUS completion register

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
