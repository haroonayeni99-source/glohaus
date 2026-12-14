# Professional business suite — release and acceptance record

## Agreed scope and preservation

The six agreed areas are no-show protection, shareable booking links, client management (CRM), automated waiting lists, financial management and business analytics. Reuse the existing Next.js application, Supabase authentication/database roles, Stripe/payment flows, Vercel project and GitHub repository. Existing customer fees, professional commissions, deposit/full-payment eligibility, cancellation/refund rules, exceptional-circumstance reviews, disputes and provider restrictions stay in force. No genuine user records are deleted or reassigned. No real customer is charged in testing.

| Area | Existing foundation | Added workflow |
| --- | --- | --- |
| No-show protection | Accepted policy snapshots, deposits/upfront choices, reminders, attendance outcomes, exceptional reviews and disputes | Connected protection guidance, client attendance history and private downloadable policy/acknowledgement/event/payment evidence; no automatic new penalty |
| Booking links | Published public profile with service pricing/options, portfolio, reviews and live availability | Native share/copy action, canonical booking link and 1024px QR download, respecting public-profile eligibility |
| CRM | Searchable client directory, blocking, participant-only appointment/preparation records | Professional-only operational notes with version conflict detection, appointment/service history, consultation and patch-test status and per-service rebooking links |
| Waiting lists | Availability, booking locks, normal checkout and durable notification infrastructure | Explicitly consented service/date/time requests; cancelled/rescheduled slot matching; private availability alerts with preferences/retries, withdrawal suppression and ordinary conflict/payment checks |
| Financial management | Payment/refund records, ledger-backed wallet, actual payout history and disputes | Idempotent manual expense records, audit-preserving voids, bounded date reports and CSV payment/fee/journal/expense records; no fictional profit, tax calculation or VAT invoice |
| Analytics | Qualified completed bookings, repeat clients, retention, acquisition sources and popular services | Attendance outcomes and busiest London weekdays, connected to the existing Business Hub; empty states use no estimated data |

## Security and reliability

- New tables use ENABLE/FORCE RLS. Existing private preparation, policy and financial tables retain their grants. Narrow procedures validate the authenticated professional before returning only the required fields.
- New API writes require authenticated account roles, same-origin JSON, strict schemas and server-derived ownership. Notes reject stale versions. Expense IDs provide retry idempotency; voiding retains the original record.
- CSV text escapes spreadsheet formula prefixes; signed numeric journal values remain numeric. Exports are private/no-store and exclude payment credentials/provider keys and client identity.
- Waiting-list creation validates the active customer, public service, blocked-client status, dates, time window, consent and count limits. Matching rechecks current public eligibility, hours, busy intervals and account status. Slots are invitations, not holds; checkout retains its existing concurrency, price, policy and payment checks.
- Each offer has a unique request/opportunity mapping. Database row locks/SKIP LOCKED permit retryable workers. Alerts use the existing notification inbox/outbox/push queues and preferences. Withdrawal suppresses unclaimed pending deliveries; an external message already being sent cannot be recalled.
- Private notes are for operational preferences. Sensitive health information remains in the existing consent-based preparation process; its private contents are not copied into notes or CRM history.
- No unrelated OAuth/calendar/social integration is enabled or changed. Public third-party restrictions remain in force.

## Rollout and rollback

Both application and database gates start disabled:

- `PROFESSIONAL_BUSINESS_SUITE_ENABLED=false`; named test profiles use `PROFESSIONAL_BUSINESS_SUITE_TEST_PROFESSIONAL_IDS`.
- `beauty.business_suite_rollout.enabled=false`; only explicitly allowed UUIDs in `test_professionals` activate booking-trigger work. Joining/matching also checks this database gate.
- Apply the additive migration before deploying routes. Test with isolated/synthetic users and explicit test allowlists before public enablement. Do not grant customer-facing roles direct access to the rollout settings.
- Roll back by disabling both gates and promoting the prior verified Vercel deployment. Preserve the new tables and records; do not drop tables or rewrite applied migration checksums. Disabled triggers return immediately without changing booking processing.
- Preview must use the existing isolated validation Supabase project, its publishable key and a dedicated least-privilege runtime login. Never copy production database/OAuth/Stripe secrets into preview. Temporary test credentials stay in restricted transient files or sensitive Vercel bindings, never in source or reports; disable temporary DB logins after acceptance.

Migration: `20261213215345_professional_business_suite.sql`. Its exact SHA-256 is recorded in `public.beauty_schema_migrations` when applied through the existing migration mechanism.

Follow-up migration `20261213223817_professional_business_waitlist_read_policy.sql` combines the two equivalent participant SELECT policies and indexes customer history and active professional requests. It does not grant direct writes or expand ownership. Both migrations were applied and checksum-recorded in the isolated database before release; applied files remain immutable.

## Evidence recorded so far

The pre-release full suite passed 1,901 tests with two skips. Subsequent API/ownership tests passed, and the production build and typecheck passed. Browser fixtures deliberately intercept fictional writes: they are regression checks, not authenticated acceptance evidence. Dedicated CI also runs the full migrations/RLS on PostgreSQL 17.

The additive migration was applied in the existing isolated validation database, with rollout disabled. All six new tables have both row-level security and forced row-level security enabled. A non-personal QA mailbox was created on the existing verified GLOHAUS receiving domain, within existing account capacity. A synthetic account completed the normal Supabase email-confirmation flow, and its signed session was checked against the exact expected user ID and mailbox. No email-confirmation control was disabled or bypassed.

Automatic approval review rejected a proposed private Gmail alias for testing because it would disclose the owner's personal address and trigger mail without specific authorisation. That route was stopped. The dedicated non-personal platform mailbox is the safer alternative; no personal Gmail address is needed for the QA flow.

The isolated project initially hibernated and returned an SSL error; its database and Auth health subsequently recovered. Dashboard connection details require a separate signed-in dashboard session. Do not weaken TLS or change network restrictions to work around connection issues.

## Acceptance checklist (not a completion claim)

### Authenticated isolated preview results

Two dedicated platform QA mailboxes completed normal email verification. The owner explicitly authorised the existing Professional Terms and 18+ declaration for those two isolated synthetic accounts; both enrolled through the authenticated application API. The isolated runtime login has only `beauty_app` membership and no owner, bypass-RLS, replication, database-creation or role-creation privileges. Preview protection remains enabled.

- A professional configured its public profile, working hours, speciality selection and published £1/zero-required-deposit synthetic service through the normal APIs. No verification/payment eligibility was overridden.
- Expense creation and identical retry returned the same ID; a changed retry returned 409. Another professional's void attempt returned 403. The owner's statement contained the exact £12.34 record, CSV downloaded successfully, and owner void succeeded while preserving the record.
- Authenticated business and waiting-list pages returned 200. The booking QR returned a real PNG. Published service setup returned 201.
- With an explicitly labelled synthetic booking fixture in the isolated database, CRM save/reload returned version 1 and the exact private preference; stale edits returned 409. The unrelated professional's history and booking-evidence requests returned 403. Evidence correctly returned null policy/payment rather than fabricating consent or a successful payment.
- Waiting-list join/retry reused the request ID; cross-account withdrawal returned 403 and owner withdrawal succeeded. A synthetic cancellation produced one matching offer and in-app notification plus one pending email. Running the real database worker procedure again produced zero duplicates. An original cancelling customer was correctly excluded. Withdrawal was tested through the authenticated API. No email delivery or paid checkout is claimed by these tests.
- All six GitHub workflows passed on `058c202aaae88ee0cf1cf05654896d2eaa302322`, including native PostgreSQL 17 and 16 Chromium/WebKit viewport/theme cases. Browser component fixtures remain regression evidence, separate from authenticated HTTP tests. A local authenticated browser run was blocked by the browser download returning HTTP 403; it was not counted as passed.
- Database issue coverage completed for security, performance and health. The new waiting-list policy warning was removed; pre-existing public-site-gate, leaked-password-protection and other-table policy warnings remain and are not described as a clean audit.

Stripe connector reauthentication was outstanding at the initial deployment. Real provider checkout and complete authenticated browser acceptance remain release blockers. Keep both public suite gates disabled until these checks pass. No provider account, verification status, payment capture, consent or real customer transaction was fabricated.

### 14 December continuation

- Stripe access is restored for the live GLOHAUS account only. Read-only inspection confirmed both production webhook endpoints are enabled and cover checkout, refunds/disputes/subscriptions and account/payout events. The one stored provider payment was reconciled against Stripe: both the capture and refund amounts match. This validates the existing record, not a new test checkout, payout or refund journey. No live transaction was changed.
- The connector does not yet expose a GLOHAUS sandbox/test context. Owner authentication/access selection is pending through Stripe's access settings. Never pass test-mode parameters against the returned live context or run live transactions to get around this restriction.
- Review found that an offer expires after 30 minutes while the email worker can retry for 23 hours. Migration `20261214053402_professional_business_waitlist_alert_freshness.sql` suppresses stale waiting-list emails before claim, including expired, withdrawn, fulfilled, blocked, unpublished-service and disabled-rollout cases. Existing non-waitlist preferences, retries and delivery eligibility are preserved. The helper is private to the existing notification role; no browser or application role gains execution rights.
- Follow-up migration `20261214054311_professional_business_waitlist_push_freshness.sql` applies that same predicate to the independent push retry queue. Existing reminder/departure checks, preferences, device validity and retry limits remain in force. Already-sent/in-flight provider messages cannot be recalled; these checks stop a stale queued job from being newly claimed.
- Fifteen isolated database tests passed, including eight new checks for fresh email/push offers, six stale/disabled states in both delivery queues and unchanged unrelated email/push alerts. Applied migration files remain immutable. The browser executable wrapper in this execution environment points to a missing browser binary, so authenticated browser acceptance is still outstanding and is not reported as passed.

- Real authenticated professional and customer sessions through the deployed app, including cross-account denial and sign-out.
- Save/reload a private note, reject a concurrent edit, validate history and consent-based preparation status.
- Share a current published profile, decode the QR and check services/prices/availability on desktop and mobile.
- Add/retry/void an expense, download CSV, and reconcile payment/refund/journal values with the source records.
- Opt into a waiting list, cancel/reschedule a synthetic appointment, run the existing worker, verify one eligible notification, booking availability and normal checkout controls; withdraw and verify suppression. Never charge a real customer.
- Verify attendance/evidence records and existing no-show/refund exemptions without changing policy or commissions.
- Run Chromium and WebKit desktop/mobile checks, existing regression/security workflows, production deployment health and error logs. Record the final commit/deployment, gate settings and genuine remaining blockers in the PR/final report.
