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

## Evidence recorded so far

The pre-release full suite passed 1,901 tests with two skips. Subsequent API/ownership tests passed, and the production build and typecheck passed. Browser fixtures deliberately intercept fictional writes: they are regression checks, not authenticated acceptance evidence. Dedicated CI also runs the full migrations/RLS on PostgreSQL 17.

The additive migration was applied in the existing isolated validation database, with rollout disabled. All six new tables have both row-level security and forced row-level security enabled. A non-personal QA mailbox was created on the existing verified GLOHAUS receiving domain, within existing account capacity. A synthetic account completed the normal Supabase email-confirmation flow, and its signed session was checked against the exact expected user ID and mailbox. No email-confirmation control was disabled or bypassed.

Automatic approval review rejected a proposed private Gmail alias for testing because it would disclose the owner's personal address and trigger mail without specific authorisation. That route was stopped. The dedicated non-personal platform mailbox is the safer alternative; no personal Gmail address is needed for the QA flow.

The isolated project initially hibernated and returned an SSL error; its database and Auth health subsequently recovered. Dashboard connection details require a separate signed-in dashboard session. Do not weaken TLS or change network restrictions to work around connection issues.

## Acceptance checklist (not a completion claim)

- Real authenticated professional and customer sessions through the deployed app, including cross-account denial and sign-out.
- Save/reload a private note, reject a concurrent edit, validate history and consent-based preparation status.
- Share a current published profile, decode the QR and check services/prices/availability on desktop and mobile.
- Add/retry/void an expense, download CSV, and reconcile payment/refund/journal values with the source records.
- Opt into a waiting list, cancel/reschedule a synthetic appointment, run the existing worker, verify one eligible notification, booking availability and normal checkout controls; withdraw and verify suppression. Never charge a real customer.
- Verify attendance/evidence records and existing no-show/refund exemptions without changing policy or commissions.
- Run Chromium and WebKit desktop/mobile checks, existing regression/security workflows, production deployment health and error logs. Record the final commit/deployment, gate settings and genuine remaining blockers in the PR/final report.
