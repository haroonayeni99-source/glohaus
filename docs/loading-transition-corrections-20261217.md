# Loading transition corrections

## Observed baseline

Owner recording: CameraRecording-64C90DDB-180A-4D6F-BDFF-142DE065318A.mp4 (15.7 seconds). Professional chrome disappears during the Bookings, Clients, Services and Wallet fallbacks. Wallet is still pending when the recording ends; it does not establish a completed Wallet load time. The bright skeleton outlines are visible. The sampled recording does not prove simultaneous completed content and a fallback; overlapping/duplicate rendering is covered by a new Suspense geometry regression.

## Corrections

- Professional header, exact branding, sidebar and five mobile destinations move outside route loading boundaries. Existing route navigation copies are suppressed by a layout context, preserving standalone component use and old URLs. Professional sign-in moves physically into an unauthenticated route group; its public URL is unchanged and cannot redirect into its own authenticated layout.
- Owner/Admin navigation and the existing top bar also live outside content boundaries. Account search has its own small Suspense state and recovery link. Its existing overview read is request-memoised, never persistently shared between accounts.
- Shared public/customer navigation is layout-owned on existing shared-header routes. Communication layouts retain the existing customer/professional mode and enforce the existing account checks. Distinct homepage/Discover layouts retain their existing screen during transitions instead of a root whole-interface fallback. Shop also retains its loaded category sidebar and content until replacement. Flow reflects genuine pending navigation.
- Skeletons have no borders, outlines, shadows or overlay positioning; low-contrast theme-relative fills and slow metallic shimmer replace wireframe boxes. CSS reveals placeholders only after 120 ms without delaying any request or completed content. Reduced motion disables reveal/shimmer/Flow/Pulse movement. Services has two form-panel placeholders; Clients has three rows; Wallet reserves seven balance cards.
- Fallbacks stay in normal content flow and are clipped to their own paint area. React Suspense owns replacement and immediate removal; no client completion timer, screenshot overlay or duplicated finished content is introduced.
- Wallet preserves product release, booking release and obligation recovery in their original order and identity transaction. Its six subsequent independent reads use one SQL snapshot instead of six round trips: nine page data commands become four. Same SQL functions, owner predicate, verification restrictions, payment gates, pricing and payout controls remain. There is no private financial cache, prefetch side effect or Stripe operation. Safe logs separate authentication and wallet-data durations without identifiers, balances or credentials.
- Page account reads are memoised only within a server render request, avoiding duplicate layout/page authorization work. Every page and API retains its own authorization. No security freshness is carried across requests.

## Validation and evidence

The new controlled Suspense browser regression verifies one persistent navigation instance, no visible completed content under the fallback, zero placeholder borders, cleanup on completion, reduced motion and light/night desktop/mobile geometry. Its test endpoint intentionally holds fixture content for inspection; this delay exists only in the test harness and is not navigation performance evidence or live acceptance.

The production-build navigation benchmark records unthrottled before/after public transitions, samples, medians and p95. It uses identical public routes and viewport sizes on the same runner; no credentials, real accounts, providers or payment operations. Private Wallet latency is not claimed from public timings or query counts. Existing production logs should be used to distinguish future authentication vs data delays.

Recordings, checks and raw timing artifacts are retained by Unified loading experience. Final measured results and deployment proof are appended to the pull request. All full repository checks must pass before merge; no release gate may be bypassed.

## Protected scope and rollback

Approved entrance assets, timeline, slogan, wordmarks and reflection are unchanged. No pricing, commissions, deposit rules, integrations, payment credentials or permissions are changed. No schema migration is needed. Manual authenticated acceptance, provider acceptance and Stripe sandbox tests remain paused. Public business-suite rollout and integration gates remain closed.

Rollback: redeploy the prior PR #277 deployment dpl_C8tcTsRga1JW2tWGFbNnoD7HrSjP. No data/schema rollback is needed.

Mixed-role booking-detail and feature-voting routes own their navigation in authenticated leaf layouts. Booking mode uses the exact existing booking ownership predicate, shared within the render request, rather than inferring ownership from a professional role. Customer and professional headers cannot be displayed together. Parent account fallbacks no longer replace the entire interface before the leaf chrome resolves.

Existing `/professional/tools` and `/professional/referrals` aliases remain outside the authenticated layout so their redirects still run before account loading. Their destination pages remain fully protected. Existing end-to-end security assertions cover both aliases.
