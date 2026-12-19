# Calendar integration completion checkpoint — 19 December 2026

## Implemented in this change
- Outlook explicit calendar listing and immutable target selection using the existing authenticated, same-origin, owner-scoped, encrypted connection path.
- Selected-calendar busy import and owned appointment export; legacy default-calendar tokens retain their existing path.
- New OAuth connections bind to the provider account ID and wait for target selection. Reconnect retains target metadata and mappings only for the same provider account. Disconnect erases credentials and retains only encrypted routing metadata.
- Read-only Calendars.Read for import; Calendars.ReadWrite requested only for optional export; offline_access for renewal. Existing User.Read is used solely to retrieve the account ID, not mail or contacts.
- No database migration or public release-gate change.

## Provider configuration actually observed/applied
Existing Entra application 94ac29cb-8482-4eba-8dc1-8c5d921e34b9 supports all Microsoft account users. The exact Web callback https://www.glohaus.shop/api/v1/professional/connections/outlook/callback was saved and verified. Delegated Calendars.Read, Calendars.ReadWrite and offline_access were saved alongside existing User.Read with explicit owner confirmation. No application permissions or tenant-wide admin consent granted. Production client ID configured in existing Vercel project. No client secret existed in Entra or the production environment metadata. Credential creation requires a manual security handoff; do not transmit secrets in chat or logs.

Entra displayed a publisher-verification requirement for new multitenant apps. No publisher verification is claimed. Google Cloud credentials console returned Site Unavailable, HTTP 403, including one reload; no configuration or Google review status could be verified.

## Outstanding development and release requirements
- Separate availability-calendar multi-selection (Google and Outlook) remains outstanding; current implementation checks the single selected calendar per connection.
- Legacy Outlook default-calendar connections must not be silently migrated to another target/account. Existing mappings require deliberate reconciliation before changing targets.
- Confirm tutorials for Microsoft 365 and universal subscriptions against the final settings and provider UI.
- Complete exact-head CI, gated deployment and post-deployment verification.
- Obtain Microsoft production credential securely, provider account consent and applicable publisher verification; restore Google Cloud access and verify API/OAuth/review configuration.
- Run actual connect, calendar selection, booking creation/reschedule/cancel, external conflict, token refresh/revocation/outage/recovery and disconnect/reconnect acceptance in authorised test accounts. Automated mocks are not real provider acceptance.
- Apple subscriptions remain read-only with provider-dependent refresh; no real-time Apple busy checking or Apple password collection is claimed. Universal private ICS import and customer appointment downloads reuse existing implementation.
- Keep Google, Outlook and Apple/public subscription release restrictions closed until approvals and live acceptance evidence exist. No real charges or paid services authorised.
