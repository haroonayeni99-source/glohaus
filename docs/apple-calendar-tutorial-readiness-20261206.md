# Apple Calendar and integration guides: acceptance checkpoint

Continue PR #259; do not repeat previously verified subscription creation, repeated refresh, replacement, revocation, privacy/ICS validation or account isolation as new discoveries.

## Independent preparation

- Reusable accessible How to connect button and inline expandable guide for Apple Calendar, Google Calendar, Outlook, Instagram, TikTok and future Facebook.
- Copy is centralised in src/content/integration-guides.ts. No credentials, media embeds, requests or access grants occur on opening a guide.
- Disabled providers remain unavailable; Facebook has no connection handler. Apple help is visible even when subscription actions are gated off.
- Apple is explicitly one-way GLOHAUS to Calendar, with client-controlled refresh delays. Google/Outlook explanations distinguish optional booking export from full two-way editing; these providers remain separate release tasks.
- Targeted Connections UI suite: 15 tests passed, including private-link clearing, connection actions and guide opening without grants. Typecheck and scoped lint passed.
- Apple setup wording checked against Apple Support https://support.apple.com/en-gb/102301 and https://support.apple.com/guide/calendar/subscribe-to-calendars-icl1022/mac . This is documentation verification, not a native-device test.

## Outstanding acceptance gates

- Current Cloud Browser GLOHAUS session redirects Connections to professional sign-in. Owner offered to restore GLOHAUS Test Studio session. Live tutorial verification and remaining signed-in booking/feed acceptance wait for that session; no login credentials were requested in chat.
- Prior disposable database coverage already exercises confirmation, rescheduling, cancellation, stable UID, UTC and DST, cancelled tombstones, real RLS, replacement and revocation. That coverage does not prove Apple Calendar fetch/refresh behaviour.
- Native Apple Calendar is unavailable on this Linux/cloud environment. An actual Mac/iPhone subscription, refresh after a booking move/cancellation, and removal must be verified on an Apple device before public enablement. A parsed ICS feed or WebKit browser test is not native Calendar acceptance.
- These tutorial changes are prepared only. They have not been deployed to production or checked against the signed-in live interface. Browser/mobile visual acceptance remains pending.
- Production CALENDAR_SUBSCRIPTION_ENABLED=false and INSTAGRAM_ENABLED=false verified on 6 December 2026. No public flags changed. Do not enable subscriptions until all remaining gates pass.
- No Google Calendar implementation work or extra social permissions begun. No optional video created; written help avoids delaying the release.
