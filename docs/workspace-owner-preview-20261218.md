# Workspace destinations and restricted owner Analytics preview

Scope: a focused refinement after PR #280. No dashboard, marketplace, public-profile or Discovery-feed redesign.

## Destinations

| Workspace choice | Existing route | Purpose |
| --- | --- | --- |
| Website Home | / | Main GLOHAUS homepage |
| Discover Professionals | /explore | Professionals, treatments and bookable services |
| Marketplace | /shop | Existing product catalogue and purchase journey |
| Professional Hub | /professional | Business management |
| My Public Profile | /p/{own published slug} | Professional's public customer-facing profile |

If no eligible published profile exists, the last choice opens the existing profile-management page. Customer account and additional hub tools remain available. Public/desktop/mobile navigation labels for /shop now say Marketplace; shopping actions and catalogue behaviour are unchanged.

## Why the new Analytics was inaccessible

Production PROFESSIONAL_BUSINESS_SUITE_ENABLED is false; its environment/DB allowlists contain no approved professional. The existing Analytics navigation therefore opens /professional/performance, while /professional/business/analytics is gated. Owner has an existing active professional role/profile; no new identity/role or account is needed.

## Preview controls

Owner-authorised separate flag: PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED. Defaults OFF in source; enabled only on the existing GLOHAUS Vercel project for the authorised owner preview.

- Page /professional/analytics-preview; API /api/v1/professional/analytics-preview (GET only).
- Both recheck the verified professional account and the server-derived owner role. Non-owner, inactive, restricted, deleted and profile-less accounts cannot use this path.
- Existing withIdentity transaction and RLS remain; reports use the authenticated owner's own professional ID. Query strings cannot select another account.
- The same analytics repository/view serves preview and release. Real records only; empty data remains empty, unavailable attribution/retention remains unavailable.
- Graph/table, metric/granularity controls, periods, comparison and CSV work on the restricted endpoints. Other unreleased finance/report links are omitted from this preview.
- No public business-suite gate, database rollout, provider flag, notification worker or payment control is enabled. No acceptance or financial mutation is permitted by the preview endpoint. No migration is required.
- Revocation: set the separate owner-preview flag false and redeploy. Existing login/security/account restrictions continue to apply; no impersonation, token in a URL or shared/public bypass exists.

Automated fixtures contain explicitly synthetic figures for regression only. They are not evidence of live earnings or authenticated acceptance. Manual authenticated, provider and Stripe sandbox acceptance testing remains paused.

## Existing social permissions and Discovery

Discovery already consumes the restricted public_social_portfolio view through publicSocialPosts and SocialPortfolio. Eligibility/publication/source controls and original links are retained. Existing scopes are instagram_business_basic and TikTok user.info.basic,video.list; public_profile was previously recorded approved for the existing Meta app. No additional scopes, applications, dependencies, credentials or OAuth callbacks are required by these navigation/layout changes.

TikTok app 7704607254674278420 was resubmitted solely for the already-authorised rejected Privacy Policy correction after PR #280 was verified live; portal confirmed In review on 18 December. Existing video and scopes retained. Do not recall/resubmit it for this navigation change. Meta portal was checked read-only on 18 December: submission 1854262195766881 remains Review in progress for instagram_business_basic; existing public_profile access is included for renewal and the earlier decision records it Approved. The app remains Unpublished. No review, scope, OAuth setting or publication state was changed. Public provider activation remains restricted pending actual approval and acceptance.
