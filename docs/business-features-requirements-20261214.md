# Six business features: requirement register

Baseline updated 16 December 2026: PRs #272, #273 and #274 are merged and deployed. Current production is commit `adba9540469b8d46937cd8da3a62606f5662e8aa`, Vercel `dpl_J3CZkqRWDgDZEXQsv9E8vqZYLirg`. This register separates implementation from acceptance; public activation remains unauthorised.

Status key: **Existing** = implemented/deployed foundation; **Added** = implemented and deployed in PRs #272–#273; **Partial** = capability with stated limits; **Missing** = not implemented. All suite additions await authenticated desktop/mobile acceptance. Manual, provider and Stripe sandbox acceptance remain paused by the owner. No feature is ready for public activation yet.

| Area | Individual requirement | Implementation and remaining work |
|---|---|---|
| No-show | Trusted-client deposit exemptions | **Implemented and deployed in PR #273.** Professional-configured explicit trust, paid completed-visit threshold, expiry, price limit, no-show/dispute/block checks; server-validated accepted quote. Discretionary deposit exemption retains mandatory commission-covering advance and booking fee; mandatory full payment wins. Payment acceptance pending. |
| No-show | Configurable cancellation periods | **Existing.** Professional policy editor and accepted booking-policy snapshots. No live configuration altered. |
| No-show | Professional policy controls | **Existing.** Professional policies, safeguards and accepted version acknowledgements. No new penalty or legal wording. |
| No-show | Attendance records | **Existing.** Completed/cancelled/no-show history with bounded history counts, not fabricated attendance. |
| No-show | Appointment reminders | **Existing.** Existing durable notification worker/preferences; provider delivery acceptance paused. |
| No-show | Dispute evidence | **Added.** Owner-checked booking policy, acknowledgements, events and recorded payments downloadable as JSON or PDF. Existing dispute and exceptional-review workflows retained. |
| Links | Personalised URL | **Existing.** Published professional slug/canonical public profile. |
| Links | Service-specific sharing | **Existing.** Valid published owned service selection; service URL query, copy and native sharing. |
| Links | QR codes | **Added.** Existing 1024px QR now records QR channel in destination; published profile/service checks retained. |
| Links | Social sharing | **Added.** Channel-labelled links and user-initiated WhatsApp sharing, copy/native-share for other social apps. No auto-posting or OAuth changes. |
| Links | Booking-source attribution | **Added / Partial.** Optional customer consent; server validates ownership and real matching waiting offer; idempotent per booking. Unknown traffic remains unknown. Channel labels can be edited by visitors and are not verified ad-platform attribution. |
| CRM | Manual client creation | **Added.** Separate private contact directory; no customer account, invitation or marketing opt-in created. |
| CRM | Contact editing/archive | **Added.** Owner-scoped edits with version conflict checks; archive preserves record. No genuine data deleted. |
| CRM | Database imports | **Added.** Strict CSV preview, lawful-basis confirmation, maximum 500 rows/500KB per batch, email duplicate skipping and retry IDs; no silent overwrites. Operational contacts only, not imported bookings or health records. |
| CRM | Database exports | **Added.** Private, formula-escaped UTF-8 contact CSV, up to 10,000 active contacts; search narrows displayed first 100. Financial CSV remains separate. |
| CRM | Spending history | **Added.** All-time recorded captured/refunded/net payments with this professional plus captured-payment appointment count, separate from the latest-100 appointment detail. Includes customer booking fees. PR #273 adds separate professional-recorded linked receipts and private-contact receipt totals; no false Stripe verification. |
| CRM | Consultation forms | **Existing.** Existing consent-based booking preparation/consultation workflow and status, retained private permissions. No duplication into contacts. |
| CRM | Patch-test records | **Existing.** Existing preparation/patch-test record and status; private health data remains within its existing consent boundary. |
| CRM | Private notes | **Existing.** Versioned notes, save timestamp, character count and browser exit warning from PR #271 preserved. Contacts have separate operational notes. |
| CRM | Automated rebooking reminders | **Added / Partial.** Customer-only per-professional opt-in/interval and opt-out, completed-visit requirement, future-booking/block suppression, periodic existing-worker scheduling, claim-time gate checks. In-app delivery implemented; email additionally requires the existing rebooking marketing consent; push requires existing reminder permission. Follow-up corrects channel checks and adds dedicated in-app reminder classification. Actual provider delivery and authenticated consent UX await acceptance; no imported contact can be targeted. |
| CRM | Privacy/consent/isolation | **Added.** FORCE RLS on new private tables, authenticated role/ownership checks, same-origin strict API writes, private/no-store exports. No professional opt-in on behalf of clients. |
| Waiting | Notification preferences | **Added in PR #273.** Customer-owned waiting-list email/push preferences, claim-time suppression and withdrawal; existing global push consent and essential appointment reminders preserved. |
| Waiting | Automatic slot offers | **Existing / Added.** Cancellation/reschedule matching reused; per-professional automatic/manual/both setting added. |
| Waiting | Manual slot offers | **Added.** Target owned active request, date/time in London, same published-service/hours/busy/block/gate checks as automatic matching; duplicate throttling. |
| Waiting | Offer response period | **Added.** Configurable 15/30/60/120-minute invitation expiry, capped at appointment start. |
| Waiting | Exclusive appointment reservation | **Implemented and deployed in PR #273.** Explicit customer claim creates exclusive 5/10/15-minute hold; expiry, release, idempotency and customer/professional locks; atomic conversion into normal checkout. Invitations alone do not reserve. Native concurrency CI passed; live acceptance remains paused. |
| Waiting | Management controls | **Added.** Private active list, settings, manual offer and owner-only close request; customers retain withdrawal. First 100 requests displayed. |
| Waiting | Recovered revenue | **Added / Partial.** Completed bookings linked to a valid customer-consented offer and actual net capture. No claim of causal uplift, net profit or unconsented attribution. |
| Waiting | Conflict/payment safeguards | **Existing.** Booking busy checks, advisory/row locks and normal checkout/payment guards retained; invitations never bypass checkout. |
| Finance | Gross revenue | **Added.** Distinct booked service value, captured payments including customer fees, refunds and net captured snapshots. Appointment-date vs journal-date methodology explicit. |
| Finance | Net earnings | **Added / Partial.** Recorded professional journal proceeds and proceeds less recorded expenses. Not guaranteed profit, settled cash or taxable income; missing/off-platform costs unknown. |
| Finance | Fees/commissions | **Existing / Added.** Detailed original quote components and recorded ledger; quoted processing/commission explicitly separated from final settlement. No fee changes. |
| Finance | Deposits | **Added / Partial.** Requested deposits distinguished from proof of collection; actual captured payments separate. Deposit-only allocation cannot be assumed for all records. |
| Finance | Outstanding balances | **Added / Partial.** Remaining service amount from fully captured/unrefunded original quote, labelled estimate. Follow-up adds audited professional-recorded settlements and unallocated actual receipts, clearly separate from Stripe-verified transactions. Refunded/disputed or unsupported allocations remain unknown; no Stripe balances or fees change. |
| Finance | Refunds | **Existing / Added.** Actual recorded refunded amounts with detailed records and monthly snapshots; refund execution unchanged. |
| Finance | Payouts | **Existing / Added.** Current wallet buckets and all-time recorded payouts clearly outside selected-period totals, linked to existing payout status/history. Historical bank reconciliation is not asserted. |
| Finance | Expenses | **Existing.** Idempotent expense creation, dated category/amount/description, audit-preserving void, existing private CSV. |
| Finance | Monthly summaries | **Added.** Every month in range included, including zero activity; partial boundary months labelled. |
| Finance | Annual summaries | **Added.** Calendar-year and custom bounded periods reuse actual statement/ledger/expenses. |
| Finance | PDF statements | **Added.** Private paginated real PDF with methodology and booking/payment records. Max 1,500 lines; narrow period if exceeded. Unsupported font characters shown as U+ codepoints; UTF-8 CSV preserves original text. Not a VAT invoice or tax filing. |
| Finance | CSV statements | **Existing / Added.** Detailed financial CSV plus analytics/current-wallet/qualified-retention/source/time/service summaries, formula-safe text. |
| Finance | UK tax-year filters | **Added.** Current year from 6 April and prior full 6 April–5 April, London dates. No tax liability calculation. |
| Finance | Genuine pending/settled/estimated figures | **Added / Partial.** Current pending/available/reserved/processing/disputed buckets separated; quote/schedule/balance estimates labelled. Settlement or bank receipt cannot be inferred solely from capture. |
| Analytics | Average appointment value | **Added.** Mean completed booked service value, not average captured cash; no data gives empty state. |
| Analytics | Occupancy | **Implemented and deployed in PR #273.** Forward-only timestamped capacity observations; actual recurring hours, gaps, blocks, supported external commitments and treatment buffers. Occupancy uses only known coverage. Unknown past or stale-calendar periods remain unknown. |
| Analytics | Unused availability | **Implemented and deployed in PR #273.** Observed available capacity minus actual occupied intervals, unioned to prevent double counting; unknown history explicitly excluded. Recording began with the production migration on 15 December 2026; earlier unknown capacity is not inferred. |
| Analytics | Highest earning services | **Added / Partial.** Booking-linked journal proceeds ranked by service, including refund/chargeback metadata; completed booked value shown separately. Not settled net profit; unallocated/product entries excluded. |
| Analytics | Busiest days/times | **Added.** Actual active/finished booking counts by London weekday/hour in custom period. |
| Analytics | Retention | **Existing / Added.** Paid, positive-net, undisputed completed clients; returning-client counts and mature first-visit 30-day cohort. Completion dates explicitly used. |
| Analytics | Rebooking rates | **Existing / Added.** Qualified clients with current confirmed future booking; counts with denominators, no prediction. |
| Analytics | Booking/acquisition sources | **Existing / Added / Partial.** Existing Business Hub acquisition measures plus optional consented booking-link channels; unknown/unverified origin not guessed. |
| Analytics | Waiting-list recovered revenue | **Added / Partial.** See waiting-list recovery limits above. |
| Analytics | Deposit/policy protected income | **Partial.** Actual journal proceeds retained on recorded cancellations/no-shows. No counterfactual income-protection or avoided-loss figure; follow-up adds review-approved retention capped by actual captures and journal proceeds. Counterfactual avoided loss is deliberately not fabricated. |
| Analytics | Monthly performance comparison | **Added / Partial.** Adjacent monthly captured/refunded/net snapshots for appointments; no claim these are settlement-date cash flows. |
| Analytics | Custom periods | **Added.** Validated London date ranges up to 366 days, same API/UI/export filters. |
| Analytics | Downloadable reports | **Added.** CSV and PDF with methodology, summary, qualified retention and breakdowns; detailed financial CSV retained. |

## Security, release and rollback

- New tables use ENABLE/FORCE RLS; no direct grants to anonymous/authenticated Data API roles. Existing application roles and narrow private procedures reused. No owner/admin, Stripe or provider permission expansion.
- Optional attribution uses a savepoint so invalid tracking cannot fail an otherwise valid booking; existing payment-not-ready rollback is retained. An attributed booking is not proof of payment.
- Imports are atomic, duplicate-safe, owner-scoped and never contact clients. Do not put health, card or identity data into operational notes.
- Rebooking opt-out remains permitted if rollout is disabled. Claimed external sends cannot be recalled. Claim-time consent, current booking/block and DB rollout checks prevent stale queued reminders.
- Migrations: `20261214203522_professional_business_operations.sql` and `20261214210013_business_statement_booking_references.sql`. Additive private tables/functions; existing matcher/read procedures are extended only after checking the expected prior definition. No real-user DML, price changes or new subscriptions.
- Both application and database suite gates remain disabled, test allowlists empty. No public activation is authorised by passing CI.
- Release order: automatic checks, apply/check migration in isolated project, native PostgreSQL CI, production migration with checksum history, merge/deploy with flags off, verify production deployment/gates/logs. Record exact refs below when completed.
- Rollback: keep both gates off, promote verified PR #273 deployment `dpl_NwytC5wbNcPNsD8ugCcMKVzMTKz1` if the workspace release requires rollback; preserve additive tables/history. Never edit an applied migration or drop customer data.

## External blockers and paused work

Stripe connector exposes only live account `acct_1UHzAcV059Un1dln`. Existing sandbox `acct_1UHzBGV051bQOeWL` was identified, but usable test credentials are not available via current Vercel/Supabase/development bindings. No production secret was copied, live key changed or charge processed. This blocks provider payment acceptance, not the development above. Owner has explicitly paused that acceptance; no action requested now.

Authenticated desktop/mobile, actual provider delivery, payment/refund and simultaneous checkout acceptance remain paused. These are not passed by unit/component fixtures. Public activation remains blocked pending acceptance and the final verified release. Unknown historical capacity, untracked acquisition sources and unreconciled financial allocation are intentional honest data boundaries, not fabricated or placeholder functionality. Unrelated social/calendar approvals do not establish readiness for this suite.

## Release evidence

PR [#272](https://github.com/haroonayeni99-source/glohaus/pull/272) contains the implementation. Local build, typecheck, lint and secret scan passed; only the existing two loading-screen image warnings remain. Restricted-role automated SQL checks cover import isolation/idempotency, reminder ownership/opt-out/rollout suppression, source attribution, manual offer duration/closure and refund-linked service proceeds. Both migrations applied/checksum-recorded in the isolated and production projects; all four private tables have forced RLS. New private procedures cannot be executed by anonymous or authenticated Data API roles. Native PostgreSQL 17 CI passed on the source revision containing both migrations and refund-adjusted service reporting. The full automatic suite passed 1,923 tests, with two existing skips; production dependency audit reported no known vulnerabilities. Production security warning counts remained unchanged and health scan had no findings. Public-site-gate execution and disabled leaked-password-protection warnings remain pre-existing; no clean platform audit is claimed. Final-head CI, deployment and gate checks were completed for PRs #272–#274. A malformed first upload was replaced and all 30 uploaded file hashes matched exact local Git blob hashes; that failed preview never reached production.

## Follow-up checkpoint — 15 December 2026

Additional source development is described in `business-final-capabilities-20261215.md`. PR #273 is now merged and production-deployed; its two immutable migrations are checksum-recorded in both isolated and production projects.

## Unified workspace follow-up

PR #273 now connects all six capabilities through a gated desktop sidebar and five-item mobile navigation, shared authenticated business shell, a period-filtered overview and dedicated protection/sharing/finance/analytics pages. Existing clients, waiting lists, contacts, services, wallet, policy, message, shop and connection workflows remain connected. The overview reuses owner-checked financial procedures, genuine payment snapshots, qualified returning-client denominators and current wallet/waiting-list counts. Errors show unavailable states rather than invented totals.

Both PR #273 migrations were applied with checksums to isolated and production projects on 15 December; public rollout and test allowlists remain closed. Source review identifies no additional missing individual capability within the six-feature register. Remaining release checks and authenticated/provider/payment acceptance are separate requirements; no public readiness is claimed here. See `professional-workspace-release-20261215.md` for final evidence.


## Verified workspace release — 16 December 2026

PR #274 deployed the simplified daily Home and shared eight-section workspace. All four workflows and 17 foundation jobs passed; 1,950 tests passed (three skipped), with 16 automated Chromium/WebKit responsive cases. Production homepage returned HTTP 200; protected routes remained protected; checked error/fatal logs were empty. Both suite gates remained off and the test allowlist empty. These are automatic/release checks, not authenticated manual or provider acceptance. See `final-launch-readiness-20261216.md` for the continuing audit and controlled release criteria.
