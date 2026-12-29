# Instagram review and production readiness — 6 December 2026

## Latest feedback —29December2026

Authenticated Meta review confirms instagram_business_basic remains not approved and the app is unpublished. The latest submission list shows23December, while feedback for1854262195766881 labels the underlying6December request. Meta explicitly requires a new complete screencast showing login, permission consent and the stated use case with English explanations/captions. Owner instructed a hold when a new recording or personal involvement is required. No new submission, recording, permission or publication was attempted. The historical submission evidence below does not represent current approval.

## Submitted

Meta app `1812717093254725` (Instagram Login app `1364896145537972`).
Submission `1854262195766881`: browser confirmed **Review in progress** after final Submit.
New request: `instagram_business_basic` only. Existing `public_profile` access was renewed; no new Facebook or Instagram permissions were requested.

The approved genuine browser-only video was uploaded to the permission request and supporting documents. Reviewer instructions describe connection, consent, retrieval, private drafts, explicit publication and Our Work display. They truthfully disclose the preauthenticated Instagram session and absence of credential entry. No claim is made that the recording meets every aspect of the previous login/caption feedback. Owner confirmed prefilled data-handling facts and expressly accepted final Platform Terms and Developer Policies before submission.

## Verified

- Current main baseline: `f4b6e9b`; 8 targeted test files, 109 tests passed; TypeScript passed.
- Genuine test-account consent, media retrieval, private drafts, explicit publication and Instagram embed rendering were observed in production.
- Live unauthorised connection POST rejected (403); invalid OAuth callback redirected with `connection=error`; malformed deauthorisation, deletion and receipt-status requests rejected (400). Responses use private/no-store caching. Privacy page returned 200.
- Meta Instagram Login settings contain the exact production OAuth callback, deauthorisation callback and data deletion URL implemented by the application.
- Vercel production `INSTAGRAM_ENABLED=false`; only the existing two professional test IDs are allowlisted. No credentials or release flags changed.
- Code review confirms minimum OAuth scope, encrypted owner/provider-bound tokens, expiring account-bound OAuth state, signed lifecycle callbacks and private-draft publication boundaries. Isolated tests are not evidence of genuine provider token expiry or every external failure mode.

## Scoped hardening

Live responses exposed the global `strict-origin-when-cross-origin` policy overriding the lifecycle handlers' intended `no-referrer` policy. Add later scoped Next header rules for the Instagram OAuth callback and Instagram lifecycle/receipt paths. Preserve unrelated pages and existing calendar subscription protections. Regression tests resolve real Next routing/header rules rather than inspecting config text.

## Release gates

Keep public Instagram OAuth OFF until Meta advanced-access approval, app publish readiness and final live acceptance are verified. After approval, verify a standard professional/reviewer can connect under the intended rollout policy; confirm denial/reconnect, actual expiry/refresh, deletion/revocation, removed/restricted source posts and account isolation in production. Do not infer these checks from unit tests. Review Meta's response for any further login/caption requirements. Validate the scoped no-referrer fix on its deployed preview before production release. Public enablement is a separate explicit release step; rollback remains `INSTAGRAM_ENABLED=false` with redeployment.
