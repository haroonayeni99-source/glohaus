# Professional business workspace completion — 14 December 2026

The owner paused testing and requested further independent implementation across the six agreed business features. No payment/provider acceptance journey, synthetic booking, external email, OAuth change or financial transaction is part of this update.

## Completed implementation

- **Booking links:** the existing whole-profile link/QR remains available. A professional can also expand published services and share a service-specific canonical link or 1024px QR. An explicit copy action works independently of native device sharing. The QR handler validates the service UUID and checks that both the professional profile and the owned service are publicly eligible. It accepts no caller-supplied destination URL.
- **Waiting lists:** the professional workspace now identifies the requested service and daily start/finish window alongside the consented customer name and date range. Clients also see the saved window in their own request history. All times are labelled London time, including midnight. Existing matching, expiry, deduplication and notification guards remain unchanged.
- **Financial records:** quick choices select the last 7/30 days, this/previous month or this/previous calendar year. These populate the existing bounded report and CSV workflow. Calendar periods use London dates; no tax return, new fee, profit estimate or provider transaction is introduced.
- **All six tools:** a collapsible numbered guide explains booking protection, whole-profile/service sharing, private client records, waiting lists, expenses/statements and the Business Hub. Links reuse the existing policy, client, wallet, availability and analytics workflows. Medical information remains in the existing consent-based preparation records.

## Scope and security

All additions remain inside the existing authenticated, gated professional business workspace. No database migration, new role, public-access change, new subscription, third-party account or credential change is required. Existing light/dark styling and navigation remain in place; added styles are scoped to the business page. The private QR response retains no-store caching and account ownership checks.

## Build and release

Typecheck, scoped lint and the production build are used to package the implementation. Acceptance testing is paused at the owner's request; compilation is not a claim of authenticated or provider acceptance. The existing repository checks may run automatically when the branch is submitted, but no payment/account/browser test journey is started manually for this update.

Keep the production business-suite application flag false and the database rollout false with an empty allowlist. Outstanding provider and authenticated acceptance requirements remain recorded in `professional-business-release-20261213.md` and PR #269. Deployment alone does not make the six features publicly ready.

Rollback: retain both disabled gates and promote the previous production deployment `dpl_6pKqWK3kPT4etHh7azHNAgZoyxL9` (commit `288ba584a54caa22193e8e367cea4a71d04ddb3d`). This update introduces no schema or data changes to undo.
