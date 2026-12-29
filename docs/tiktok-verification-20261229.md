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
