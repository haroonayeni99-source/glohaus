# Final development and controlled launch register — 16 December 2026

## Verified baseline and scope

Production baseline is merged PR #274, `adba9540469b8d46937cd8da3a62606f5662e8aa`, Vercel `dpl_J3CZkqRWDgDZEXQsv9E8vqZYLirg`. PR #273's two immutable migrations are applied/checksummed in isolated and production databases. No schema change is required by this audit.

The individual six-feature register is `business-features-requirements-20261214.md`; its stale “not deployed” entries have been corrected. “Implemented” never means acceptance passed or permission to activate.

## Workspace and customer review

This is a source, route and automated regression audit. Manual authenticated acceptance, provider testing and Stripe sandbox testing remain paused. It does not certify every live interaction or make a blanket accessibility/concurrency guarantee.

| Surface reviewed | Existing behaviour and audit result |
|---|---|
| Professional Home/navigation/More/Settings | Daily overview, eight consistent desktop groups and five mobile destinations implemented in #274. Legacy Tools/referral/business anchors remain supported. |
| Bookings/shared booking detail/availability | Existing paginated schedule, protected shared detail and availability controls reused. Found and fixed the wallet dispute link pointing to nonexistent `/professional/bookings/:id`; it now uses `/account/bookings/:id`, which checks account and booking access. |
| Clients/contact directory/consultations/patch tests | Private account-scoped workflows and consent boundaries retained; imports do not create accounts or marketing consent. |
| Services/bundles/portfolio/posts/profile | Existing editor routes retained, scoped workspace hierarchy and contextual help from #274. No customer or professional data was rewritten. |
| Finance/wallet/settlements/commission | Actual records, pending/settled distinctions, labelled estimates, manual-vs-Stripe distinctions retained. Essential dispute/fee/withdrawal disclosures remain visible. |
| Analytics/performance/referrals | Actual-data reports and honest unknown history; detailed reporting stays outside Home. |
| Protection/policies/waiting/sharing | Dedicated gated pages retain server controls; no activation or payment-setting changes. |
| Seller Hub/products/orders/LIVE/plans/connections/notifications/setup | Existing eligibility/security controls and routes retained; no duplicate implementation introduced. |
| Professional loading/error | Added a concise status-announced loading boundary for professional routes. Existing specialised availability loading and protected error recovery remain. |
| Customer registration | Existing role selection, safe return paths, session recovery, email confirmation and required consent retained. |
| Discovery/public profiles/service detail | Existing taxonomy, published visibility, service selection and direct booking links reused. No customer redesign introduced. |
| Booking/checkout/appointment management | Existing date/policy retry handling, resumable checkout, accepted quote, waiting-hold and conflict controls retained. Real payment and simultaneous live checkout acceptance remain required. |
| Messaging/reviews | Existing participant scoping, bounded history, load-earlier states, send/review busy controls and verified-booking eligibility retained. |

Static literal JSX navigation across 98 page routes produced no unmatched page destinations. This does not cover every computed link; the computed dispute link was identified separately. Existing automated suites cover customer auth, discovery bounds, booking date/recovery/payment returns, messaging navigation/history and review flows. Browser fixture coverage is not live account acceptance.

## Six features

| Feature | Development position | Remaining acceptance |
|---|---|---|
| No-show protection | Implemented/deployed #272–#273: professional policy controls, trust eligibility checks, mandatory payment precedence, attendance/reminders/evidence. | Trusted/expired/ineligible clients; mandatory advance/full payment; policy snapshots; actual reminder delivery and disputes. |
| Shareable booking links | Implemented/deployed: personalised/service links, QR/native/social sharing and consented attribution. | Device sharing/QR scan; service preselection; consent and unknown-source behaviour. |
| Client management | Implemented/deployed: contacts/import/export/spending/preparation/private notes/consented rebooking. | Authenticated privacy/isolation, import conflicts, consent withdrawal and actual notifications. |
| Waiting lists | Implemented/deployed: settings, manual/automatic offers, preferences, exclusive claims/expiry/release/checkout, genuine recovery figures. | Multiple simultaneous customers, abandonment/expiry/reconnect, normal checkout and actual notifications. |
| Finance | Implemented/deployed: real ledger, fees/refunds/payouts/expenses/statements/tax-year filters; manual receipts never Stripe verification. | Payment/refund/payout reconciliation and manual settlements with real account/provider evidence. |
| Analytics | Implemented/deployed: real performance/retention/source/recovery reports and forward-recorded capacity. | Working hours/breaks/holidays/buffers/external busy/DST acceptance; financial reconciliation and exports. |

No additional feature expansion is proposed. Unknown historical capacity, unconsented attribution, unallocated payments and counterfactual avoided losses remain unknown intentionally. Final acceptance can still reveal defects requiring development.

## Integration status

All production public provider flags were read as false on 16 December: Google Calendar, Microsoft Calendar, Instagram, TikTok and private calendar subscriptions. Existing named QA allowances were preserved, not expanded. Production business-suite application flag is false; database rollout is false with zero test professionals.

| Integration | Technical status / external boundary |
|---|---|
| Google Calendar | Existing selected-calendar/OAuth/refresh/sync/ownership safeguards implemented. Cloud project/API/consent verification and real-account acceptance remain unconfirmed; previous Cloud access was forbidden. No approval claimed. |
| Instagram | Existing callback/app binding, importer, tutorial and optional publishing controls retained. Last known replacement review submitted 6 December, reference `1854262195766881`; current approval not independently confirmed in this audit. |
| TikTok | Production portal directly observed **In review** on 16 December, app `7704607254674278420`. Existing demo and icon-fix revision remain submitted. No recall, resubmission or permission change performed. |
| Apple Calendar | Existing private one-way subscription and tutorial implemented. Real Apple client acceptance paused; no two-way sync claimed. |
| Microsoft Outlook | Audit found blind mapped-event writes. This follow-up adds private ownership markers, bounded duplicate recovery, private event content, conditional ETag writes, safe missing-event handling and connection-lock/mapping atomicity. Unsupported providers cannot fall through to Microsoft. Unmarked legacy exports fail closed and require explicit reconciliation; no unrelated event is modified. Microsoft account recovery/configuration and live Graph conditional-write behaviour still require acceptance. |

Outlook uses existing permissions only (ReadBasic import; ReadWrite for opted export). Reference: Microsoft Graph event resource and single-value legacy extended-property create/get documentation. No new tenant, credential, scope or paid account was introduced.

## Security and operational limits

- Preserve authentication, owner-scoped SQL, FORCE RLS, encrypted tokens, same-origin writes, webhook/cron authentication and no-store private exports.
- Native SQL concurrency and isolation CI and responsive browser/security suites remain mandatory before merge. Provider HTTP mocks do not establish provider acceptance.
- Final CI found newly published `GHSA-rfgr-cjwv-66j6` in transitive semver 6.3.1 and 7.8.5. The follow-up pins patched 6.3.2 and 7.8.6 within their existing majors, without upgrading unrelated packages or weakening the audit gate. Final-head dependency audit must pass.
- Existing database advisor warnings, including disabled leaked-password protection and intentional public-site gate execution, are not silently “fixed” by widening access or changing subscriptions. The latest platform scan had no critical findings; existing warnings require tracked risk review before broad launch.
- Notification scheduling exists; actual email/push delivery, retry/recovery under provider failure and consent withdrawal need acceptance evidence. Never treat a queued notification as delivered.
- No live Stripe secrets/settings, prices, commissions, legal policies, genuine records or approval gates were changed.

## Controlled release and rollback

1. Merge only after required automated workflows succeed; deploy with all current gates unchanged.
2. Confirm exact production commit/READY aliases, protected pages, error logs and application/database gate state. Keep migration history immutable.
3. When the owner resumes acceptance, use existing isolated synthetic accounts and sandbox payment credentials; no real charges. Cover desktop/mobile, cross-account access, keyboard/focus/contrast, real notifications, bookings/cancellation/rescheduling, concurrent holds, DST and financial reconciliation.
4. Resolve any acceptance defects and obtain relevant provider approvals independently of suite approval. Never enable an unapproved integration as a side effect of business-feature release.
5. After explicit activation authorisation, use a small named professional cohort in both existing gates. Monitor failed bookings/syncs/notifications, abandoned holds, reconciliation differences, 4xx/5xx and permission failures. Pause on any privacy, double-booking or monetary discrepancy.
6. Expand only after accepted cohort evidence. Kill switch: turn both suite gates off and clear cohort; preserve records and allow opt-outs. Roll back application to verified #274 deployment above if this follow-up regresses; never drop additive data or alter applied migrations. Calendar exported events are not deleted during rollback.

## Owner involvement

No routine approval is requested. Future owner involvement is limited to resuming paused acceptance, obtaining unavailable sandbox/account access, mandatory provider authentication/identity declarations, and eventual public activation authorisation. Approval waiting time and paused acceptance are genuine launch blockers; a deployment alone cannot remove them.

## Follow-up release evidence

Recorded in the accompanying pull request after final-head checks and deployment. Until then, the deployed baseline remains #274; new source changes above are not described as production verified.
