# Professional workspace simplification — 15 December 2026

Baseline: PR #273, production commit f4022daa1784a14492b79ae908d35bb67538268e, deployment dpl_NwytC5wbNcPNsD8ugCcMKVzMTKz1. Separate UI/read-model follow-up; no database migration, new provider integration, prices, commissions, legal versions or live payment settings.

## Daily use and navigation

Main sections: Home, Bookings, Clients, Services, Portfolio, Finances, Analytics and Settings. Existing tools sit in expandable submenus. Mobile: Home, Bookings, Clients, Finances and More. More is an authenticated secondary index using the same catalogue, not a duplicate dashboard. Old Tools URLs redirect to More. Old referral URLs and homepage referral fragments lead to the existing Analytics referrals section. Old business fragments lead to dedicated sections.

Home shows a short greeting, four essential figures, quick actions, actual appointments starting today in Europe/London, and actionable unread-message/order/dispute tasks. Only incomplete core setup, restrictions or near-exhausted Starter eligibility prompt a prominent action. No automatic opening of tutorials or repeated successful-verification banners. Data failures show unavailable states.

LIVE, referrals, detailed analytics, review statistics, plan-specific insights and profile appearance remain in their dedicated destinations. Premium-only quiet-day insights retain their existing plan condition. Profile visibility/boost actions remain in Business profile, with existing acceptance controls; hidden discovery status remains visible on Home. Existing service, product, Seller Hub, messaging, connected accounts, verification, account-security and sign-out workflows stay reachable.

Financial definitions and all transactional fees/consents remain available and visible at the relevant action. Non-transactional help, advanced appearance controls and secondary report breakdowns use native expandable disclosure. No CSS truncation conceals errors or critical text. Customer and Owner layouts are outside the new style scope.

The six-feature release gates remain unchanged. Navigation hides gated destinations when closed; APIs and database controls remain authoritative. Existing professional navigation/usability changes do not enable the gated business APIs or any provider integrations.

## Route audit

| Route | Treatment |
|---|---|
| `/professional/availability` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/bookings` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/bundles` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/analytics` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/contacts` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/controls` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/finance` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/protection` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/reports` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/settlements` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/sharing` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/business/waiting` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/clients/[id]` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/clients` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/commission` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/connections` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/launch` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/live` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/more` | New authenticated index of existing actions, using the same eight-section navigation catalogue. |
| `/professional/orders` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional` | Daily work only: greeting, four figures, today’s actual London schedule, quick actions and genuine attention items. |
| `/professional/performance` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/plans` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/policies` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/portfolio` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/posts` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/products` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/profile` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/referrals` | Legacy redirect preserved; destination remains authenticated. |
| `/professional/reviews` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/seller-hub` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/services` | Concise title, action-first structure or dedicated secondary destination; existing permissions and actions retained. |
| `/professional/settings/notifications` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/settings` | New authenticated index of existing actions, using the same eight-section navigation catalogue. |
| `/professional/setup` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/sign-in` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |
| `/professional/tools` | Legacy redirect preserved; destination remains authenticated. |
| `/professional/wallet` | Shared navigation and hierarchy; essential payment, eligibility, privacy, consent or security content retained. |

Shared components also reviewed: professional navigation, dashboard, client directory, profile editor, profile appearance, business reports, trust controls, waiting settings, contact/receipt forms and connection guides. Reusable forms/API mutations are retained. Financial, medical/patch-test, safety and consent notices are deliberately not removed to meet a text-reduction target.

## Validation and evidence

Automatic coverage includes real restricted-role London-date schedule isolation, returning-professional Home without upsells, visible restrictions/messages, eight navigation groups, gated-link suppression and preservation of Seller Hub/LIVE/referrals/security routes. Chromium/WebKit checks cover 320/390/768/1440 widths in Light/Night mode, navigation semantics, target sizes, no horizontal overflow and screenshots.

Before screenshots: GLOHAUS_Professional_Dashboard_Desktop.png and GLOHAUS_Professional_Dashboard_Mobile.png, from PR #273's labelled synthetic component fixture. After screenshots come from the same kind of empty synthetic fixture, never live acceptance evidence. No real bookings, charges, external provider sends or manual acceptance performed.

Local full-suite checkpoint: 1,948 passed and 3 skipped before two additional homepage assertions; targeted final SQL/navigation checks passed 41 with 1 native-only skip. Final-head CI and production references must be recorded in the pull request before deployment is claimed.

## Rollback and remaining acceptance

Revert this app change or promote PR #273 deployment dpl_NwytC5wbNcPNsD8ugCcMKVzMTKz1; retain all database history and keep both business-suite gates closed. This PR has no migration to roll back. Manual authenticated desktop/mobile, provider and Stripe sandbox acceptance remain paused; six-feature public activation remains prohibited pending acceptance. A successful automatic fixture is not authenticated production acceptance.
