# Integration release — 4 December 2026

## Scope

Preserve existing OAuth, import/export, viewer and booking code. Add Apple Calendar Mac/disconnect instructions and identify each connected calendar's direction. GLOHAUS remains the booking system of record: external edits never reschedule GLOHAUS bookings. Direct Instagram publishing is a separate project and is not requested by the current basic import permission.

## Provider evidence

- Meta app 1812717093254725, submission 1812721253254309: observed `public_profile` approved and `instagram_business_basic` rejected. Reason: **Screencast Not Aligned with Use Case Details**. App remains Unpublished. This supersedes the historical review-in-progress observation. Do not enable public Instagram OAuth.
- Google production client ID/secret bindings exist. Public `GOOGLE_CALENDAR_ENABLED=false`. Cloud Console returned `Site Unavailable`; API activation, consent, authorised domain, exact redirect, test users and verification could not be independently confirmed.
- TikTok Developer Portal requires email/password sign-in. Review result unverified. Production `TIKTOK_ENABLED=false`; existing owner-only sandbox remains separate.
- Microsoft production flag remains false. Existing account recovery is required; no replacement account, tenant or app was created.

## Genuine recording checklist

Meta's replacement recording must show the real professional signing into GLOHAUS, opening Business Tools, connecting Instagram through the complete Meta/Instagram login, granting `instagram_business_basic`, returning successfully, importing photos/reels/videos as private drafts, deliberately publishing selected work, and viewing it in All Work. Demonstrate playback/mute/swipe, hide, disconnect and deletion instructions. English UI and explanatory captions; mask tokens, credentials and unrelated personal content. A fixture recording is not a substitute. Use the existing submission's Request again action only after a genuine recording is available; preserve legal declarations for the owner.

TikTok: verify Login Kit + Display API and `user.info.basic,video.list`; show real consent/callback, private video imports, explicit publication, mixed All Work display, playback/mute/swipe, hide and disconnect. Check whether the current submission actually requests another recording before replacing it.

Google: reuse **GLOHAUS Website**, authorised domain `glohaus.shop`, origin `https://www.glohaus.shop`, redirect `https://www.glohaus.shop/api/v1/professional/connections/google/callback`. Request `calendar.events.readonly` for availability only, `calendar.events` only with optional export. Existing verification draft and scope justifications are in provider-review-packet-20261112.md. Real acceptance must cover initial consent, expiry/refresh, revoked consent/reconnect, overlapping busy event, export, reschedule/cancel of the same event, repeated sync without duplicates. Public release remains gated on verification.

Microsoft: once the existing owner account is recovered, inspect its existing registration at Entra. Web callback `https://www.glohaus.shop/api/v1/professional/connections/outlook/callback`; delegated `Calendars.ReadBasic` for import or `Calendars.ReadWrite` for optional export, plus `offline_access`. Do not create another tenant/account.

## Apple activation and rollback

The existing proposed schema is additive, contains only per-professional token hashes and uses FORCE RLS. Apply it first to the existing isolated validation database; verify owner-only access before production. Preserve the existing production encryption key. Never copy it into preview. `CALENDAR_SUBSCRIPTION_ENABLED=false` is the kill switch; disable and redeploy to roll back without dropping data. Revocation/regeneration invalidates old links; readers holding a current private bearer URL can see appointment times, so these links must remain secret. Apple controls polling and may retain downloaded events until the subscribed calendar is removed.

## Validation

Local Node 24.22.3: full existing suite 229 files, 1,838 passing / 2 skipped. Lint zero errors, two existing next/no-img-element warnings. Production build passed. Additional final UI test verifies sync direction and disconnect instructions. No provider approval, real-account consent, device test or payment has been inferred from fixture tests.
