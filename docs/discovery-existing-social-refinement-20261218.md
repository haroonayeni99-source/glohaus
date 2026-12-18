# Discovery: reuse existing authorised social content

This is a presentation refinement after PR #281. The existing Discovery feed, native posts, editorial content, saved/following views, navigation, branding and marketplace booking/purchase journeys remain in place.

## Change

Authorised public social cards were previously rendered in a separate compact portfolio below the feed. They now appear as vertical scroll-snap slides inside the existing For you feed, after GLOHAUS community posts and before editorial inspiration. The duplicate below-feed section is removed.

The exact existing SocialCard, thumbnails, Instagram embed and TikTok player are reused. Provider attribution, professional/profile links, original-post hyperlinks, booking/service actions, content reporting, unavailable-media feedback and click-to-load cookie disclosure are retained. No provider iframe is created automatically.

The existing restricted public_social_portfolio database view and publicSocialPosts query remain authoritative. Client presentation also rejects drafts, hidden/unavailable/mismatched sources and duplicate IDs. Existing compact limits (24 professionals, up to three posts each) are retained. Saved/following behaviour is unchanged; this does not pretend that a GLOHAUS like changes a provider's likes or introduce cross-provider write actions.

Scoped CSS applies only to social slides inside Discovery. Public profiles and their portfolios are not restyled. Taller existing social cards remain scrollable without clipping source links or consent controls; previous/next navigation selects actual slide positions rather than assuming every card has equal height. Reduced-motion preferences are retained.

## Existing scope and review status

| Existing app | Existing scope/access | Verified status on 18 December 2026 | Action for this presentation change |
| --- | --- | --- | --- |
| Meta GLOHAUS 1812717093254725 | instagram_business_basic | Existing submission 1854262195766881: Review in progress; app Unpublished | Retain; no additional request |
| Same Meta app | public_profile | Earlier decision Approved; included for existing-access renewal | Retain; no change |
| TikTok GLOHAUS 7704607254674278420 | user.info.basic, video.list | In review after the separately authorised Privacy Policy correction | Retain; no recall/resubmission |

These existing scopes describe the established authorised account/media-read architecture, not a guarantee of public production approval. The refinement does not add API calls, private-content access, posting, messaging or comment/reaction write operations. It does not expand OAuth consent or change app credentials, callbacks, API versions, integrations, approval submissions or activation flags. Any future operation beyond those established capabilities requires a separate review before pursuing permissions.

Official references:
- https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/
- https://developers.tiktok.com/docs/en/display-api-get-started
- https://developers.tiktok.com/docs/en/tiktok-api-scopes

## Verification and release

Automated checks cover unique/eligible source rendering, original links and booking actions, no initial provider iframe, current visibility bounds and the existing player lifecycle. The existing Discover/Story browser regression additionally verifies inline social slides at desktop/mobile widths in both themes, with external provider requests blocked and checked absent before opt-in. Synthetic fixture media is explicitly test data, not real account/provider acceptance.

Manual authenticated acceptance, provider and Stripe sandbox testing remain paused. No database migration, paid service, new application, permission request or public integration activation is required. A code rollback only is needed if a presentation defect appears; source imports and stored records are unchanged.

## Confirmed operator and remaining legal requirements

Haroon Ayeni trading as GLOHAUS remains the sole-trader operator. No new company exists. Public legal address and ICO registration reference remain unconfirmed; no residential address or invented registration is published. PR #280's factual notices are live; contractual drafts/acceptance rollout remain held for final information and review.

The existing owner checklist identifies the separate geographic establishment/legal-service address requirements, lowest-cost options using authorised existing premises/accountant/workspace arrangements, and the ICO assessment. ICO permits an alternative/PO Box address for its public register, which does not alone satisfy the separate website geographic-address requirement. If Tier 1 applies, the current fee is £52/year (£47 by Direct Debit); no purchase, registration or financial commitment has been made. See GLOHAUS_Owner_Legal_Actions.md and the deployed Legal Centre for the status distinction.
