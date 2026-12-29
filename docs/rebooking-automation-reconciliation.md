# Optional rebooking automation reconciliation

27 December 2026. Source preparation only. No real messages, provider requests, financial commitments or production migration occurred.

The earlier #207 scoped pilot uses a separate sender/outbox. The current application uses named-professional customer consent and the existing notification/email/push pipeline. This batch reconciles its safety requirements into that pipeline instead of introducing a second sender.

Implemented source:

- Independent `REBOOKING_AUTOMATION_ENABLED` kill switch, OFF by default; neither business-suite access nor a test cohort authorises reminder sending.
- Separate default-disabled Owner SQL controls with daily/monthly caps. Professional controls default paused. Customer opt-in remains owned by the customer and named professional.
- Latest completed paid booking only, zero refunds and no refund decisions, appeals, processor disputes or active marketplace complaint hold. An ineligible latest visit cannot cause fallback to an older visit.
- A unique immutable-by-runtime reservation binds each queued reminder to its actual booking. Caps reserve logical reminders, not projected deliveries. The daily reservation allowance conservatively includes the rolling prior 24 hours as well as the London calendar day, so delayed prior-day reminders cannot create spare capacity.
- Eligibility and consent rechecked at email/push claim, including professional pause and Owner stop. London delivery hours 09:00–20:00, including daylight saving. Other notification kinds preserve their existing rules.
- Global unsubscribe repeatedly revokes named preferences and suppresses unclaimed email/push jobs even if global marketing consent was already off. Preparation, named consent changes, global unsubscribe and pause/Owner changes serialize on one queue lock. A provider request already in flight cannot be recalled.
- Rebooking emails include the existing global unsubscribe URL; unrelated professional notifications do not gain marketing text.

Verification: five focused isolated database/policy tests pass; 36 existing business database tests pass with one existing skip after explicit test-only Owner/professional/runtime opt-ins and paid-booking fixtures. TypeScript and scoped lint pass for the recovered integration. These are fixture checks, not hosted sending or production acceptance.

Protected Owner/professional HTTP/UI controls and per-service professional interval overrides are now implemented behind independent default-OFF `REBOOKING_CONTROLS_ENABLED`. Owner settings require meaningful explanations and remain inaccessible to delegated admins; service changes bind the real professional and service in SQL. Customer longer intervals always apply. The source pages are `/admin/rebooking-automation` and `/professional/settings/rebooking`; their APIs preserve strict schemas, same-origin checks and account guards. Ten focused safety/API tests pass, including service override/removal and rejection of arbitrary professional targets. Expanded cap/concurrent-queue, browser and delivery-provider acceptance remain required. Sending must remain OFF; recovery, reviewed migrations, hosted consent/MFA/session checks, unsubscribe delivery acceptance and release evidence must precede activation.
