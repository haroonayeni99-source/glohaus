# Unified loading coverage and release evidence

Historical PR #277 coverage. The current navigation ownership, removed whole-page fallbacks and mixed-role boundaries are documented in [Loading transition corrections](loading-transition-corrections-20261217.md). The boundary list below records the original release rather than the corrected layout architecture.

Approved artwork, wordmark assets, slogan and initial metallic reflection remain unchanged. No backend payment, policy, identity or provider code is changed. All release gates retain their existing values.

Flow delegates real pending lifetime to Next useLinkStatus; modified/external/download/hash navigation retains Next Link behaviour. It does not invent percentages or wait for a timer. Default Next prefetch remains intact; no aggressive private-route prefetch or cross-account cache is added.

Skeletons contain no guessed account data. Dedicated list, finance, card, portfolio and profile patterns are used at route boundaries. Existing persistent business navigation remains outside its child fallback. Routes that render their own authenticated navigation cannot retain that navigation during their entire replacement without a wider layout restructure; this release does not invent account identity to display private navigation.

Pulse reuses the shared LoadingDots component. Its existing short display threshold suppresses flashes; it never delays completion or starts a request. Action wraps existing pending/disabled controls, leaves idle labels untouched, and does not replace server idempotency. Existing success/error messages and form state are preserved. String-valued multi-action state is matched to its active target. Reduced-motion removes animations.

Public platform label reads are memoised with React cache for one server render request only; failures and account data are not placed in a shared persistent cache. No latency improvement is claimed until measurements complete.

## Boundary coverage
- `.`
- `account`
- `account/bookings`
- `account/notifications`
- `account/profile`
- `admin`
- `discover`
- `messages`
- `p/[slug]`
- `p/[slug]/services/[id]`
- `professional`
- `professional/availability`
- `professional/bookings`
- `professional/business/analytics`
- `professional/business/contacts`
- `professional/business/finance`
- `professional/business/settlements`
- `professional/clients`
- `professional/connections`
- `professional/portfolio`
- `professional/wallet`
- `security`
- `shop`

## Shared Flow imports (148)
- `src/components/admin-professional-activity.tsx`
- `src/components/example-professional-listings.tsx`
- `src/components/professional-page-preview.tsx`
- `src/components/message-centre.tsx`
- `src/components/professional-next-steps.tsx`
- `src/components/discovery-quick-view.tsx`
- `src/components/auth-gate.tsx`
- `src/components/auth-frame.tsx`
- `src/components/geographic-map.tsx`
- `src/components/review-form.tsx`
- `src/components/professional-notification-bell.tsx`
- `src/components/discover-navigation.tsx`
- `src/components/profile-examples-reset.tsx`
- `src/components/product-order-reply-helper.tsx`
- `src/components/product-order-list.tsx`
- `src/components/professional-profile-customization.tsx`
- `src/components/booking-list.tsx`
- `src/components/access-message.tsx`
- `src/components/admin-professional-policies.tsx`
- `src/components/add-to-cart-button.tsx`
- `src/components/owner-device-check.tsx`
- `src/components/contact-form.tsx`
- `src/components/social-portfolio.tsx`
- `src/components/pwa-shell.tsx`
- `src/components/email-auth-form.tsx`
- `src/components/service-product-link-builder.tsx`
- `src/components/professional-client-directory.tsx`
- `src/components/forgot-password-form.tsx`
- `src/components/owner-auth-accounts.tsx`
- `src/components/london-map-overview.tsx`
- `src/components/booking-policies-panel.tsx`
- `src/components/booking-actions.tsx`
- `src/components/site-footer.tsx`
- `src/components/booking-navigation.tsx`
- `src/components/customer-appointment-push.tsx`
- `src/components/founding-programme-offer.tsx`
- `src/components/workspace-shell.tsx`
- `src/components/connect-button.tsx`
- `src/components/professional-activity-status.tsx`
- `src/components/mobile-customer-home.tsx`
- `src/components/professional-notification-settings.tsx`
- `src/components/professional-dashboard.tsx`
- `src/components/cart-manager.tsx`
- `src/components/marketing-unsubscribe.tsx`
- `src/components/cream-concept.tsx`
- `src/components/business-connections.tsx`
- `src/components/reset-password-form.tsx`
- `src/components/faq-content.tsx`
- `src/components/engagement-preferences.tsx`
- `src/components/home-marketplace-guide.tsx`
- `src/components/discovery-feed.tsx`
- `src/components/booking-confirmation.tsx`
- `src/components/bottom-navigation.tsx`
- `src/components/our-work.tsx`
- `src/components/professional-profile.tsx`
- `src/components/discovery-live-strip.tsx`
- `src/components/home-story.tsx`
- `src/components/owner-example-profiles.tsx`
- `src/components/enrolment-form.tsx`
- `src/components/owner-dashboard-overview.tsx`
- `src/components/professional-locator-map.tsx`
- `src/components/professional-navigation.tsx`
- `src/components/booking-picker.tsx`
- `src/components/brand.tsx`
- `src/components/policy-page.tsx`
- `src/components/admin-navigation.tsx`
- `src/components/desktop-customer-home.tsx`
- `src/components/communications-settings.tsx`
- `src/components/marketplace-navigation.tsx`
- `src/components/notification-inbox.tsx`
- `src/components/mobile-site-menu.tsx`
- `src/components/glohaus-header.tsx`
- `src/components/professional-card.tsx`
- `src/components/professional-products-manager.tsx`
- `src/components/website-status-control.tsx`
- `src/components/professional-editor.tsx`
- `src/components/explore-map-experience.tsx`
- `src/app/error.tsx`
- `src/app/not-found.tsx`
- `src/components/professional-business/workspace-navigation.tsx`
- `src/components/professional-business/report-view.tsx`
- `src/components/professional-business/getting-started.tsx`
- `src/components/professional-business/plan-insights.tsx`
- `src/components/professional-business/overview.tsx`
- `src/components/professional-business/trust-controls-view.tsx`
- `src/app/notifications/page.tsx`
- `src/app/explore/page.tsx`
- `src/app/how-it-works/page.tsx`
- `src/app/profile-examples/page.tsx`
- `src/app/professional-preview/page.tsx`
- `src/app/wallet/page.tsx`
- `src/app/contact/page.tsx`
- `src/app/customer-preview/page.tsx`
- `src/app/admin/error.tsx`
- `src/app/admin/page.tsx`
- `src/app/shop/page.tsx`
- `src/app/account/page.tsx`
- `src/app/about/page.tsx`
- `src/app/maintenance/page.tsx`
- `src/app/privacy/page.tsx`
- `src/app/install/page.tsx`
- `src/app/waiting-list/page.tsx`
- `src/app/posts/[id]/page.tsx`
- `src/app/profile-examples/[slug]/page.tsx`
- `src/app/professional/posts/page.tsx`
- `src/app/professional/seller-hub/page.tsx`
- `src/app/professional/more/page.tsx`
- `src/app/professional/services/page.tsx`
- `src/app/professional/availability/page.tsx`
- `src/app/professional/setup/page.tsx`
- `src/app/professional/business/page.tsx`
- `src/app/professional/wallet/page.tsx`
- `src/app/professional/profile/page.tsx`
- `src/app/professional/performance/page.tsx`
- `src/app/professional/live/page.tsx`
- `src/app/professional/reviews/page.tsx`
- `src/app/professional/portfolio/page.tsx`
- `src/app/professional/sign-in/page.tsx`
- `src/app/professional/bundles/page.tsx`
- `src/app/professional/connections/page.tsx`
- `src/app/professional/settings/page.tsx`
- `src/app/professional/plans/page.tsx`
- `src/app/professional/launch/page.tsx`
- `src/app/professional/business/settlements/page.tsx`
- `src/app/professional/business/contacts/page.tsx`
- `src/app/professional/business/waiting/page.tsx`
- `src/app/professional/business/sharing/page.tsx`
- `src/app/professional/clients/[id]/page.tsx`
- `src/app/professional/settings/notifications/page.tsx`
- `src/app/live/[sessionId]/page.tsx`
- `src/app/security/[[...security]]/page.tsx`
- `src/app/sign-in/[[...sign-in]]/page.tsx`
- `src/app/admin/growth/page.tsx`
- `src/app/admin/quality-control/page.tsx`
- `src/app/admin/verification/page.tsx`
- `src/app/admin/engagement/page.tsx`
- `src/app/admin/growth/review/page.tsx`
- `src/app/account/notifications/page.tsx`
- `src/app/account/profile/page.tsx`
- `src/app/account/rebooking/page.tsx`
- `src/app/account/reviews/page.tsx`
- `src/app/account/saved/page.tsx`
- `src/app/account/following/page.tsx`
- `src/app/account/invite/page.tsx`
- `src/app/account/bookings/[id]/page.tsx`
- `src/app/i/[token]/page.tsx`
- `src/app/p/[slug]/services/[id]/page.tsx`
- `src/app/sign-up/[[...sign-up]]/page.tsx`

## Action components (91)
- `src/components/google-calendar-selection.tsx`
- `src/components/admin-professional-activity.tsx`
- `src/components/post-actions.tsx`
- `src/components/owner-service-safeguards.tsx`
- `src/components/homepage-media-control.tsx`
- `src/components/dispute-response-form.tsx`
- `src/components/time-off-editor.tsx`
- `src/components/payout-dashboard-button.tsx`
- `src/components/message-centre.tsx`
- `src/components/admin-taxonomy-manager.tsx`
- `src/components/admin-category-manager.tsx`
- `src/components/admin-manager.tsx`
- `src/components/review-form.tsx`
- `src/components/content-media-upload.tsx`
- `src/components/owner-user-actions.tsx`
- `src/components/owner-marketing-panel.tsx`
- `src/components/customer-profile-editor.tsx`
- `src/components/content-report-button.tsx`
- `src/components/professional-profile-customization.tsx`
- `src/components/founding-programme-controls.tsx`
- `src/components/marketing-preferences-form.tsx`
- `src/components/booking-fee-control.tsx`
- `src/components/admin-professional-policies.tsx`
- `src/components/review-response-form.tsx`
- `src/components/mfa-manager.tsx`
- `src/components/owner-quality-diagnostics.tsx`
- `src/components/calendar-subscription.tsx`
- `src/components/add-to-cart-button.tsx`
- `src/components/automatic-journey-route.tsx`
- `src/components/contact-form.tsx`
- `src/components/portfolio-editor.tsx`
- `src/components/email-auth-form.tsx`
- `src/components/last-minute-editor.tsx`
- `src/components/client-block-control.tsx`
- `src/components/feature-votes.tsx`
- `src/components/service-product-link-builder.tsx`
- `src/components/customer-source-confirmation.tsx`
- `src/components/profile-photo-editor.tsx`
- `src/components/forgot-password-form.tsx`
- `src/components/payout-reconciliation-panel.tsx`
- `src/components/booking-policies-panel.tsx`
- `src/components/seller-away-settings.tsx`
- `src/components/refund-appeal-form.tsx`
- `src/components/support-mail-panel.tsx`
- `src/components/customer-appointment-push.tsx`
- `src/components/support-operations.tsx`
- `src/components/owner-social-sync.tsx`
- `src/components/discover-follow-button.tsx`
- `src/components/speciality-editor.tsx`
- `src/components/professional-commission-panel.tsx`
- `src/components/connect-button.tsx`
- `src/components/professional-activity-status.tsx`
- `src/components/owner-controls.tsx`
- `src/components/appointment-arrival.tsx`
- `src/components/professional-notification-settings.tsx`
- `src/components/admin-support-inbox.tsx`
- `src/components/professional-policy-editor.tsx`
- `src/components/admin-journey-routing.tsx`
- `src/components/post-editor.tsx`
- `src/components/story-editor.tsx`
- `src/components/marketing-unsubscribe.tsx`
- `src/components/shop-fee-control.tsx`
- `src/components/business-connections.tsx`
- `src/components/reset-password-form.tsx`
- `src/components/support-ticket.tsx`
- `src/components/engagement-preferences.tsx`
- `src/components/verification-requirements.tsx`
- `src/components/professional-location-editor.tsx`
- `src/components/admin-arrival.tsx`
- `src/components/withdrawal-form.tsx`
- `src/components/professional-plan-actions.tsx`
- `src/components/commission-control-centre.tsx`
- `src/components/owner-example-profiles.tsx`
- `src/components/owner-quality-release-status.tsx`
- `src/components/live-broadcast.tsx`
- `src/components/enrolment-form.tsx`
- `src/components/availability-editor.tsx`
- `src/components/refund-form.tsx`
- `src/components/follow-professional-button.tsx`
- `src/components/booking-journey-location.tsx`
- `src/components/admin-label-editor.tsx`
- `src/components/account-controls.tsx`
- `src/components/professional-products-manager.tsx`
- `src/components/website-status-control.tsx`
- `src/components/professional-editor.tsx`
- `src/components/explore-map-experience.tsx`
- `src/components/homepage-category-media-control.tsx`
- `src/components/professional-business/final-forms.tsx`
- `src/components/professional-business/rebooking-preference.tsx`
- `src/components/professional-business/operations-forms.tsx`
- `src/components/professional-business/forms.tsx`

## Pulse usage
- `src/components/loading-dots.tsx`
- `src/components/loading-system.tsx`
- `src/components/booking-actions.tsx`
- `src/components/cart-manager.tsx`
- `src/components/our-work.tsx`
- `src/components/booking-picker.tsx`
- `src/components/notification-inbox.tsx`

## Examples and performance

The Unified loading experience workflow captures desktop/mobile, light/night examples of all four behaviours, with explicit controlled-example labels. They are not live authenticated acceptance. It checks indicators disappear when the example operation completes. Navigation measurement compares real local production builds of the PR base and proposed source, using identical warm public routes and viewport sizes on the same runner. It waits for visible destination content and removal of the route fallback, not just a changed URL, then reports samples, median and p95; fixture/local public-route results cannot establish database-heavy authenticated production performance. Provider, manual account and Stripe acceptance remain paused. Raw measurement and screenshot artifacts are retained with the workflow.

## Release

Required workflows, compilation, typecheck, lint, full tests and new loading browser/performance checks must pass before merge. No database migration is required. Verify READY production commit, aliases, anonymous private-route protection, logs and unchanged rollout flags. Rollback is the existing PR #275 deployment dpl_5o7hmHD2KXw3VYqaN9aPKCp4nXnH, retaining data and gates. Final evidence is recorded in the PR to avoid another source-only deployment cycle.

Media placeholders reserve portrait ratios for discovery/portfolios, square product media for Shop, a profile avatar/header and ledger space below finance summary cards.

Server-action forms: 12 submit buttons in Owner growth/review and invitation forms additionally use React useFormStatus. Existing name/value/form action payloads are retained; all submit controls are disabled during a real server action while only the selected named action shows busy feedback. These controls do not invent a client pending timer or invoke an extra request.

Action scope: the shared client control records only a weak DOM-key activation marker. At the actual pending edge it claims the clicked/implicit submitter; a shared form-level disabled flag cannot create competing indicators on every sibling. Independently pending actions retain their own indicator until completion. Idle button text, default actions, native named payloads and server idempotency are preserved. Message history and discovery pagination use the same Pulse, as do connection-result refreshes; no additional data request is introduced.

Single-service public pages use a policy panel and appointment-action placeholder rather than the discovery card grid. Public route headers and bottom navigation remain available in their shared fallback.

Private route boundaries reuse their professional/admin main-container classes, so a persistent sidebar cannot overlap the placeholder. Public timing checks select a visible navigation link rather than a hidden responsive header copy.

The professional Home today query now uses half-open UTC bounds computed from London midnights, rather than applying a date cast to every stored appointment. Its existing professional/start/id index is confirmed present in production. The isolated PostgreSQL fixture checks identical spring/fall/winter results and owner filtering, and records EXPLAIN ANALYZE timings for 100,000 explicitly synthetic records. These query timings are not production latency or authenticated acceptance. The original public-route navigation samples, including their slow outlier, remain evidence rather than being discarded.
