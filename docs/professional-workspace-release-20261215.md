# Unified professional workspace — 15 December 2026

Continues PR #273 without replacing existing integrations or financial infrastructure.

## Implemented

- One gate-controlled desktop sidebar and five-item mobile bottom navigation; active destinations map contacts, settlement, wallet, trust and reporting routes into their business sections. All existing tools and customer view remain reachable.
- Authenticated shared shell and retryable error boundary across business pages. Six dedicated sections connect booking protection, sharing, clients, waiting lists, finances and analytics.
- Period-filtered home overview: actual net capture, recorded professional proceeds, known collected partial deposits/advances, qualified returning-client percentage with denominator, known outstanding balances, current pending wallet earnings, current waiting requests and observed occupancy. Payment snapshots, receipt dates, journal dates and current balances are labelled distinctly.
- Reuses existing APIs, owner-checked procedures and private forms; no new service, account, price, commission or legal version. Private data is never substituted with mock values in production.
- Extends automatic coverage with a trusted mandatory-advance payment ledger case, repeated payment recording, cross-professional overview isolation, navigation mapping and Chromium/WebKit responsive layout assertions.

## Database evidence

`20261215053723_professional_business_final_capabilities.sql`, SHA256 `152b520e774e4611fec583b41caa572680a381ff9100228d2b488cf85795bdc7`, applied and checksum-recorded in isolated and production databases. Seven private tables force RLS; sampled new private procedures have no anon/authenticated execution. Production capacity recording began with three genuine profile observations. Both rollout switches remain disabled and test-professional list empty.

`20261215205414_professional_business_policy_cleanup.sql` removes only two newly introduced policies duplicating pre-existing identical worker SELECT policies. No role or row visibility expands; no underlying private records change.

## Verification boundaries

The original PR #273 head passed all five automatic GitHub workflows, including native PostgreSQL concurrency. Follow-up local targeted checks cover real restricted-role SQL and mandatory-advance payment bookkeeping. Final-head CI, hosted deployment, aliases and logs must be verified before claiming deployment completion.

Local browser execution was blocked because this environment has only a Chromium launcher without its executable, and browser download returned HTTP403. The existing GitHub runner/browser preparation is used for the full Chromium/WebKit matrix; no coverage is removed. Screenshots are generated from clearly labelled synthetic automatic component fixtures and are not authenticated production acceptance evidence.

Manual desktop/mobile acceptance, actual email/push provider delivery, real calendar-provider acceptance and Stripe sandbox acceptance remain paused. Stripe sandbox access remains unavailable from current bindings. None of these gates is bypassed by CI.

## Requirement audit and outstanding work

The individual six-feature register remains `business-features-requirements-20261214.md`. The agreed capabilities are implemented in source, subject to final automatic release validation. Trust retains mandatory commission advance and full prepayment; exclusive holds retain normal checkout; unknown earlier capacity is never backfilled; professional receipts do not alter Stripe balances, fees or verified-payment status.

Outstanding: final automatic CI/browser evidence, deployment verification and paused authenticated/provider/payment acceptance before any public activation. If CI exposes defects they remain development work until fixed. No owner action is requested while acceptance stays paused.

## Rollback

Keep both release gates disabled. Revert the app to PR #272 deployment `dpl_7gdmigN2XYeCJkLM2Zo4CfLEWhWt` if needed. Preserve additive tables, capacity history and append-only financial receipts/void history. Applied migration files are immutable; follow-up changes require new migrations.
