# TikTok priority verification —29December2026

- Existing sandbox7704605851088259093 (GLOHAUS portfolio validation) was inspected read-only. It retains the exact production callback, user.info.basic/video.list and the existing target account matching the stored profile URL. Apply changes was not pressed.
- Existing developer app:7704607254674278420. Authenticated Production dashboard states Live since22December2026 at13:28. user.info.basic and video.list are retained. No new app, sandbox, scope or credential was created.
- Production public TikTok and Instagram connection flags remain false. Existing sandbox configuration is present; secret values were neither decrypted nor displayed.
- Actual /p/vyyghuhu page exposes the stored TikTok profile URL and an existing published video. These pre-existing test records were only inspected, never newly published. In the TikTok work viewer, explicit embed consent, progressing playback, pause/resume, sound control state and unloading were observed. No subjective audio quality or physical-device acceptance is claimed.
- Current saved TikTok connection: RECONNECT_REQUIRED, last success22November2026. This is an expired/unusable authorisation dependency, not pending developer-app approval. No bearer token or ciphertext was read. The current Connections request leads to professional sign-in; the professional account owner must authenticate and grant TikTok consent before a fresh import can be observed. No database-identity impersonation or silent public enablement is appropriate.
- Source correction: OAuth callback now rechecks TikTok provider eligibility just before token exchange, preserving test allowlists after a consent flow starts. Tests prove denied access has no exchange/store/sync and the permitted sandbox path still stores and imports. Profile-link tests cover tracking removal, video/profile separation and deceptive URL rejection.
- Evidence:92 existing scoped tests passed;3 new checks passed with the affected sandbox rerun (9 total checks in2 files); lint and TypeScript passed. CI/deployment status is separate.

## Instagram — feedback only

Meta app1812717093254725 remains unpublished. Latest submission list shows the23December non-approval; feedback for1854262195766881 labels the underlying6December request. It requires a new end-to-end screencast including login, permission consent and the described use case with English explanations/captions. Existing public_profile renewal does not approve instagram_business_basic. The Owner requested a hold if a new recording or personal involvement is needed, so no Request again or Publish action was taken.

## Production release

PR305 passed all seven exact-head workflows atb3632efb94cef23ab69635ffd7c134961a36c92c and merged asa43a8acb306ae8b57ccb7e76338a06ae60c86164. Vercel dpl_Cs3HmJd5isbXxd7xDzZsHWxgjHtU is READY on www.glohaus.shop. An unauthenticated callback returned303 to the existing error route. This confirms safe negative handling, not successful personal OAuth or a fresh provider import. Original public connection flags remain off.

## Signed-in QA continuation

The user signed into cueace183, the existing GLOHAUS Test Studio QA profile (ea635ae1-ac33-465e-9bdb-f2e4e226a878). Existing Google/Instagram QA records confirm the profile was already authorised for provider testing. Only the private TikTok sandbox allowlist was extended to include it, preserving14183ddb-0ff2-46f6-b86d-5c5eeb7c0ba9. Rollback is removal of only the additional EA profile from TIKTOK_SANDBOX_PROFESSIONAL_IDS and redeployment; public TIKTOK_ENABLED remains false throughout.

Deployment dpl_12xUgP2LVGVS2JoCeuXmZtfWoheo is READY on www.glohaus.shop at the unchanged accepted a43a8acb306ae8b57ccb7e76338a06ae60c86164 code. Actual connect, repeat authorisation/reconnect and explicit refresh succeeded. The existing provider session satisfied OAuth; no additional personal login was needed. Source metadata confirms1 connected connection,1 imported draft and0 public posts for this profile. No newly imported post was published; the profile itself was already published before this work, so optional empty profile links were left unchanged rather than adding new public QA material.

The imported original7704750717797551393 plays directly on TikTok (progress observed through its21-second duration). Both GLOHAUS preview and TikTok own Share→Embed preview show the same unavailable-video state. This establishes an external embed limitation without claiming a specific privacy/region cause. No creator settings or permissions were changed. The original-link fallback is usable; another existing public TikTok clip played in GLOHAUS in the preceding check. The private import/reconnect flow is now genuinely verified on this QA profile, but intended production OAuth and embeddable imported-clip acceptance remain release prerequisites. Keep public connections off. Instagram remains on hold.

## Production-mode acceptance preparation

On continuation from d9d6fc19, the connected professional session successfully played alternate existing public video 7701881991129566494 through GLOHAUS, paused at 70% and unloaded. This is an embeddable alternate playback test, not another owned import. The connected TikTok profile shows only the one previously imported video. Its own embed still fails with no disclosed specific cause.

Private-preview autoplay errors (TikTok code 3002) now request manual Play instead of falsely classifying the video as unsupported. Other embed failures explain that the original may still play on TikTok and retain its link. Message origin/source/marker checks and consent remain unchanged. Official reference: https://developers.tiktok.com/doc/embed-player/ .

TIKTOK_TEST_PROFESSIONAL_IDS now permits exact private production testers with production credentials while the public flag stays false. Sandbox membership wins until explicitly removed; no implicit token/app conversion. 31 affected checks, scoped lint and TypeScript passed. New code has not yet completed release CI/deployment.

Authenticated Vercel dashboard filtered to TIKTOK confirms no production TIKTOK_CLIENT_ID or TIKTOK_CLIENT_SECRET: only the existing sandbox pair, sandbox allowlist and public false flag exist. Production app approval is already Live; a masked enabled secret exists. Secure production credential configuration in haroon-glohaus/glohaus1 requires action-time consent before copying/saving the secret. Nothing was revealed or stored. Following consent, private production QA must finish before public activation. Instagram stays on hold.
