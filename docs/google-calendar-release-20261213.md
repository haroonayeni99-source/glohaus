# Google Calendar release and verification packet — 13 December 2026

## Release boundary

Reuse the existing GLOHAUS Website OAuth client, production credentials, encrypted business connections, durable polling/webhook worker and booking conflict controls. `GOOGLE_CALENDAR_ENABLED=false` must remain false until Cloud configuration, Google approval and real acceptance are evidenced. Named test professionals use the existing `GOOGLE_CALENDAR_TEST_PROFESSIONAL_IDS` allowlist; do not open access globally for testing. No production secrets belong in this document or preview environments.

Existing production client ID, client secret and encryption key bindings were confirmed present by metadata only. Google Cloud returned HTTP 403 (Forbidden), “Site Unavailable”, in Cloud Browser, including one reload. API enablement, project identity, OAuth publishing state, client settings, domain ownership and verification status therefore remain unconfirmed. GLOHAUS professional Connections redirects to professional sign-in in the current browser session. No real account consent, live calendar event operations, payment or verification submission is claimed.

## Implemented behaviour

- Google consent adds read-only calendar-list access for explicit calendar selection. Event access is read-only unless optional appointment export is selected. Missing granted scopes or offline refresh credentials reject the connection.
- Connection identity is derived from the Google primary calendar identity, with a hashed logical connection label. Credentials and selected calendar metadata are encrypted for the authenticated professional/provider.
- New connections wait for explicit target selection before importing or exporting. The target remains fixed after selection to prevent event IDs from being applied to another calendar. Support is required to change an established target; automatic calendar migration is intentionally unsupported.
- Selected calendar busy import retains only event identifiers and start/end times. Titles, descriptions, location, attendees and personal event content are excluded from the list request and customer availability responses. Only the selected calendar is checked; commitments on other calendars do not block slots.
- Google exports use deterministic booking IDs and private GLOHAUS ownership properties. Update/delete and POST-conflict recovery verify ownership and use ETags/If-Match. Unknown ownership, missing mapped events and concurrent modifications fail safely and retry through the existing worker without erasing the last busy snapshot. Legacy unmarked exports require support review before changes.
- Disconnect removes access/refresh tokens, cancels local sync and removes imported busy blocks; existing Google events remain. Only encrypted target metadata is retained so the same account can reconnect to its existing mappings safely. Existing watch notifications cannot reactivate a disconnected connection.
- All-day boundaries use the selected calendar's IANA timezone, including DST and fractional offsets. A nonexistent midnight fails closed.
- Existing fresh-calendar checks before booking, database professional locks/conflict checks, durable retries, incremental mapping persistence and cross-account policies remain. Each Google remote write is serialised with disconnect/reconnect and its mapping. Google and GLOHAUS cannot atomically lock each other's systems: an external Google client can create an overlap after a preflight fetch. This limitation must remain explicit in the UI.
- Existing illustrated setup guide now explains selection and how synchronisation works. UI browser fixtures are fictional/intercepted and do not constitute live acceptance.

## Google Cloud configuration to verify when access is restored

Use the existing project and existing Web application OAuth client; do not create replacements unnecessarily.

| Setting | Required value |
| --- | --- |
| API | Google Calendar API (`calendar-json.googleapis.com`) enabled |
| App | Existing GLOHAUS Website application; retain verified owner-controlled contacts |
| Audience | Existing External application; named test users while testing |
| Domain | `glohaus.shop`, ownership verified through Google's required mechanism |
| Home | `https://www.glohaus.shop` |
| Privacy | `https://www.glohaus.shop/privacy` |
| Terms | `https://www.glohaus.shop/terms` |
| Web origin | `https://www.glohaus.shop` |
| Redirect | `https://www.glohaus.shop/api/v1/professional/connections/google/callback` |
| Public gate | `GOOGLE_CALENDAR_ENABLED=false` until approval and acceptance |

Required scopes:

1. `https://www.googleapis.com/auth/calendar.calendarlist.readonly`: list calendars the professional can read (or write when export is selected), displaying name/timezone for explicit selection. Never add/remove calendars or change sharing.
2. `https://www.googleapis.com/auth/calendar.events.readonly`: import busy intervals, recurring instances, cancellation and transparency; API fields exclude private event details. Used for import-only connections.
3. `https://www.googleapis.com/auth/calendar.events`: requested instead of events.readonly only when the professional opts into exporting appointments to a writable selected calendar. Used to create, update and remove private GLOHAUS-owned booking events; never mutate unrelated events. This scope supports calendars shared with write access as well as owned calendars; full calendar/settings/sharing scopes are unnecessary.

Verification explanation: GLOHAUS is a UK professional appointment booking platform. Professionals optionally connect a Google calendar so private commitments block customer booking availability. Customers see only available/unavailable slots. Optional export places a private “GLOHAUS appointment” containing booking times and opaque ownership metadata in the selected calendar. It contains no customer names/contact information or service notes. OAuth refresh credentials are encrypted, access is restricted to the owning professional, and disconnect deletes stored OAuth tokens. No Gmail, Drive, Contacts, admin or calendar-sharing scopes are requested.

Review Google's actual verification requirements and current publishing status in the console. Submit only truthful declarations supported by live evidence. Any mandatory personal attestation must be completed by the owner. A script is prepared below; a real demonstration recording is still required.

Official references consulted: https://developers.google.com/workspace/calendar/api/auth ; https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list ; https://developers.google.com/workspace/calendar/api/guides/extended-properties ; https://developers.google.com/workspace/calendar/api/guides/version-resources .

## Real acceptance / recording script (pending, not passed)

Use a consenting Google test user and the existing GLOHAUS Test Studio professional. Record clean browser content without credentials, authorization codes, tokens or personal calendar details. Use fictional event names and genuine test bookings with the site's existing test-payment mechanism; never charge a real customer or weaken payment/booking guards.

1. Establish the test professional identity and add only it to the existing Google test allowlist. Keep the public gate false.
2. Connect import-only; show the exact consent scopes, return to GLOHAUS and select the intended calendar. Confirm account identity, calendar selection, connected status and last-success time.
3. Create a fictional busy external commitment in the selected calendar. Show the corresponding slot unavailable to a separate customer. Confirm event names/details are absent from customer responses. Confirm free/cancelled events do not block and an all-day/DST event blocks the correct local interval.
4. Disconnect and reconnect the same account. Confirm selected target retained, credentials refreshed, no duplicate connection or event, and another professional cannot list or mutate its connection.
5. Reconnect with optional export and grant its requested scope. Create a real test booking through the normal booking/payment workflow. Show exactly one private GLOHAUS event. Reschedule through GLOHAUS; show the same event ID/time updated. Cancel using the normal cancellation/refund rules; show only that event removed. Confirm unrelated external events unchanged.
6. Exercise simultaneous customer attempts at one slot; confirm only one succeeds. Attempt a booking overlapping the external busy event; confirm rejection. Document the external-system race limitation.
7. Verify expiry/refresh, revocation, an API outage and retry. Confirm missing permissions require reconnect, failed/stale calendars pause new slots, retries create no duplicates and status recovers. Never deliberately revoke credentials shared by unrelated integrations.
8. Demonstrate desktop Chromium and mobile/WebKit layouts, beginner guide and disconnect/reconnect. Retain recording and test evidence in the existing project review packet.
9. Complete the actual Google verification form with the real recording and truthful declarations, record the submission reference/status, then wait for approval. Only after all live acceptance passes should public availability be separately enabled.

## Outstanding constraints

Cloud Console HTTP 403 prevents owner/project/consent/API/verification work. Current GLOHAUS professional session is signed out; authentication and Google account consent require owner participation when a usable configuration is available. Public launch and live acceptance remain blocked. Deployment of gated code is not evidence of a production-ready integration.
