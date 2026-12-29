# Release gate review — 29 December 2026

This review covers all 38 directly named runtime ENABLED/APPROVED/READY variables found in src at checkpoint70882b70. These are source predicates, not a claim that all variables are configured or disabled. Dynamic provider and persisted release-mode gates are listed separately. No secret values are included.

Read-only production pg_proc inspection confirmed no Academy, digital-delivery or feature_release_access functions. Existing admin/finance/shop/booking functions are present. This is concrete dependency evidence, not recovery verification.

| Runtime predicate | Dependency | Decision / exact limitation | First source reference |
|---|---|---|---|
| `ACADEMY_ACCOUNT_LINKING_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/modules/applications/intake.ts:37` |
| `ACADEMY_APPROVED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/app/api/academy/videos/route.ts:17` |
| `ACADEMY_BROWSING_ENABLED` | Existing display / Owner pause | Preserve current live browsing; no payment or migration prerequisite for approved public display. | `src/modules/academy/public-catalogue.ts:22` |
| `ACADEMY_CERTIFICATES_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/app/api/v1/academy/certificates/route.ts:10` |
| `ACADEMY_COURSE_MANAGEMENT_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/modules/academy/professional-workspace.ts:14` |
| `ACADEMY_COURSE_PUBLICATION_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/modules/academy/professional-workspace.ts:200` |
| `ACADEMY_COURSE_RECOGNITION_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/app/professional/academy/recognition/page.tsx:20` |
| `ACADEMY_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/app/api/academy/videos/route.ts:16` |
| `ACADEMY_KLARNA_APPROVED` | External payment provider | Requires actual approved provider configuration and payment acceptance; no new activation. | `src/app/api/v1/academy/route.ts:23` |
| `ACADEMY_LEARNER_REVIEWS_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/app/professional/academy/reviews/page.tsx:19` |
| `ACADEMY_PUBLIC_ACTIVATION_APPROVED` | Verification / migration | Operational authoring/publication acceptance; public catalogue and partnership information must be independent. | `src/modules/release-control/server.ts:99` |
| `ACADEMY_TRAINER_TERMS_APPROVED` | Legal / financial policy | Do not accept draft terms or infer commissions; non-payment approval remains separate. | `src/modules/academy/professional-workspace.ts:25` |
| `ADMIN_ACADEMY_REFUND_AUTHORITY_ENABLED` | Migration / security verification | New delegation/session/audit/authority functions are absent from production; retain MFA, scope and refund limits. | `src/app/api/v1/admin/academy-refunds/route.ts:22` |
| `ADMIN_ATTEMPT_AUDIT_ENABLED` | Migration / security verification | New delegation/session/audit/authority functions are absent from production; retain MFA, scope and refund limits. | `src/modules/admin-permissions/attempts.ts:36` |
| `ADMIN_DELEGATION_ENABLED` | Migration / security verification | New delegation/session/audit/authority functions are absent from production; retain MFA, scope and refund limits. | `src/modules/admin-permissions/management.ts:46` |
| `ADMIN_REFUND_AUTHORITY_ENABLED` | Migration / security verification | New delegation/session/audit/authority functions are absent from production; retain MFA, scope and refund limits. | `src/app/api/v1/admin/product-refunds/route.ts:21` |
| `ADMIN_SESSION_ENFORCEMENT_ENABLED` | Migration / security verification | New delegation/session/audit/authority functions are absent from production; retain MFA, scope and refund limits. | `src/lib/page-access.tsx:48` |
| `CALENDAR_SUBSCRIPTION_ENABLED` | External account / device verification | Encrypted token/feed implementation exists; actual authorised feed and Apple client acceptance remain distinct. | `src/modules/business-tools/subscription.ts:13` |
| `DIGITAL_PRODUCT_DELIVERY_ENABLED` | Migration / storage/payment verification | Purchased buyer binding and delivery/refund records require missing schema; genuine private Blob and provider acceptance required. | `src/app/professional/products/page.tsx:47` |
| `ENGAGEMENT_ANALYTICS_ENABLED` | Migration / privacy verification | Consent, retention and reliable denominators remain necessary; no inferred conversion metrics. | `src/modules/website-analytics/config.ts:7` |
| `INSTAGRAM_AUTO_PUBLISH_ENABLED` | External approval / consent | Public publishing needs provider approval and real account consent; imports and disconnects remain separate. | `src/modules/business-tools/repository.ts:447` |
| `LEGAL_ACCEPTANCE_ENABLED` | Legal / financial policy | Do not accept draft terms or infer commissions; non-payment approval remains separate. | `src/modules/legal/acceptance.ts:5` |
| `MARKETPLACE_COMPLAINT_HOLDS_ENABLED` | Migration / financial-provider verification | Require canonical schema, real ledger/provider acceptance and unchanged financial terms. | `src/app/resolution-centre/page.tsx:19` |
| `OUR_WORK_IMMERSIVE_ENABLED` | Existing display / Owner pause | Preserve current live browsing; no payment or migration prerequisite for approved public display. | `src/lib/our-work-immersive-rollout.ts:6` |
| `OUR_WORK_VIEWER_ENABLED` | Existing display / Owner pause | Preserve current live browsing; no payment or migration prerequisite for approved public display. | `src/lib/our-work-rollout.ts:6` |
| `OWNER_ADJUDICATED_PRODUCT_REFUNDS_ENABLED` | Migration / financial-provider verification | Require canonical schema, real ledger/provider acceptance and unchanged financial terms. | `src/app/api/v1/admin/product-refunds/adjudications/route.ts:23` |
| `OWNER_ADJUDICATED_SERVICE_REFUNDS_ENABLED` | Migration / financial-provider verification | Require canonical schema, real ledger/provider acceptance and unchanged financial terms. | `src/app/api/v1/admin/service-refunds/adjudications/route.ts:23` |
| `OWNER_RELEASE_CONTROLS_ENABLED` | Migration / security verification | feature_release_access is absent in production; six-mode storage cannot be activated by an environment toggle alone. | `src/app/api/v1/admin/releases/route.ts:40` |
| `PAYOUT_SOURCE_ALLOCATION_ENABLED` | Migration / financial-provider verification | Require canonical schema, real ledger/provider acceptance and unchanged financial terms. | `src/app/api/v1/professional/withdrawals/route.ts:133` |
| `PROFESSIONAL_ANALYTICS_OWNER_PREVIEW_ENABLED` | Preview access | Preview is not commercial acceptance; preserve exclusive Owner access. | `src/modules/professional-business/owner-preview.ts:6` |
| `PROFESSIONAL_BUSINESS_SUITE_ENABLED` | Existing-account / feature acceptance | Existing business functions are present in production; verify each real feature rather than require unrelated Academy recovery. Persistent child modes apply only after their schema exists. | `src/app/api/v1/availability/route.ts:23` |
| `REBOOKING_AUTOMATION_ENABLED` | Migration / consent / sender verification | Do not equate control availability with permission to send; retain unsubscribe/caps/quiet hours. | `src/modules/notifications/rebooking.ts:4` |
| `REBOOKING_CONTROLS_ENABLED` | Migration / role verification | Separate controls from sender activation; new configuration schema is required. | `src/app/admin/page.tsx:803` |
| `REGULATED_SPECIALTIES_APPROVED` | Safety / compliance | Retain higher-risk category restrictions and required evidence. | `src/lib/db.ts:180` |
| `RESOLUTION_CENTRE_ENABLED` | Migration / financial-provider verification | Require canonical schema, real ledger/provider acceptance and unchanged financial terms. | `src/app/resolution-centre/page.tsx:12` |
| `SIMPLIFIED_PROFESSIONAL_APPLICATIONS_ENABLED` | Migration / feature-specific verification | New Academy/application functions are absent from production. Approval, media, reviews and certificates need their own role/evidence acceptance; payments remain separately restricted. | `src/modules/applications/intake.ts:36` |
| `SOCIAL_AUTO_PUBLISH_ENABLED` | External approval / consent | Public publishing needs provider approval and real account consent; imports and disconnects remain separate. | `src/app/api/v1/professional/connections/route.ts:65` |
| `SUPPORT_EMAIL_FORWARDING_ENABLED` | Private external delivery verification | Retain configured recipient/forwarding rules; no unsolicited transmission or changed recipient. | `src/app/api/v1/admin/support/mail/route.ts:25` |

## Dynamic and persistent controls

- Google, Microsoft, ICS, Instagram and TikTok provider ENABLED/configuration/test-account gates: independent provider approvals, encrypted account binding and genuine provider acceptance; not automatically a Supabase recovery dependency. Google production credentials and redeployment metadata are recorded separately; they do not prove OAuth/sync.
- Owner release catalogue modes: public, coming soon, hidden, Owner only, invite only and paused, with parent-child boundaries. Do not flip existing decisions during this review. Direct API/account actions keep role and payment checks.
- Rewards release approval and draft commercial terms: unapproved financial terms, not a routine technical gate.
- Academy Partnerships informational page: unnecessary operational restriction identified. A separate public-information browsing policy is prepared in PR303, retaining persisted parent/partnership hiding and pauses where controls are enabled. It grants no approval, enrolment, instructor management or payment right. Existing contact intake is used; no unavailable application route is advertised.
- Products: existing listing/cart/order flows do not require Academy schema. PR303 fixes pre-render overlap between quantity edits, clearing and checkout; payment release restrictions and server idempotency remain unchanged.

## Five priority areas

Academy and Owner/finance counted criteria remain in ACCEPTANCE-COUNT-WORKSHEET.md. Those percentages represent documented criterion coverage, not overall project effort. Products M1–M6 and security controls S1–S5 now have explicit scoped counts in the worksheet. These counts do not certify full commercial purchase journeys or a completed whole-site security audit. Existing public rendering, security/native CI and unit evidence is reused. Genuine all-role production purchasing, provider effects and protected acceptance remain unverified.

## Persisted release catalogue — individual boundaries

| Feature | Specific dependency / disposition |
|---|---|
| `marketplace-services` | Preserve existing public acquisition; existing booking/cart/payment controls apply. New Academy schema is unrelated. |
| `marketplace-products` | Preserve existing public acquisition; existing booking/cart/payment controls apply. New Academy schema is unrelated. |
| `business-suite` | Existing business schema is present. Individual professional acceptance and parent/child settings apply; no blanket new Academy recovery prerequisite. |
| `business-protection` | Existing business schema is present. Individual professional acceptance and parent/child settings apply; no blanket new Academy recovery prerequisite. |
| `business-sharing` | Existing business schema is present. Individual professional acceptance and parent/child settings apply; no blanket new Academy recovery prerequisite. |
| `business-contacts` | Existing business schema is present. Individual professional acceptance and parent/child settings apply; no blanket new Academy recovery prerequisite. |
| `business-waiting` | Existing business schema is present. Individual professional acceptance and parent/child settings apply; no blanket new Academy recovery prerequisite. |
| `business-finance` | Existing business schema is present. Individual professional acceptance and parent/child settings apply; no blanket new Academy recovery prerequisite. |
| `business-analytics` | Existing business schema is present. Individual professional acceptance and parent/child settings apply; no blanket new Academy recovery prerequisite. |
| `tattoo-artistry` | Higher-risk legal/safety/insurance eligibility remains restricted. |
| `body-piercing` | Higher-risk legal/safety/insurance eligibility remains restricted. |
| `google-calendar` | Provider-specific configuration, actual account consent, approval and sync/import acceptance; not a generic Academy migration dependency. |
| `microsoft-calendar` | Provider-specific configuration, actual account consent, approval and sync/import acceptance; not a generic Academy migration dependency. |
| `apple-calendar` | Retain explicit Owner mode and feature-specific acceptance; no automatic financial or security expansion. |
| `universal-calendar` | Provider-specific configuration, actual account consent, approval and sync/import acceptance; not a generic Academy migration dependency. |
| `instagram` | Provider-specific configuration, actual account consent, approval and sync/import acceptance; not a generic Academy migration dependency. |
| `tiktok` | Provider-specific configuration, actual account consent, approval and sync/import acceptance; not a generic Academy migration dependency. |
| `live` | Existing room configuration, consent and eligibility; preserve current availability without assuming approval of new high-risk/public streaming. |
| `academy` | Public catalogue already independent. Operational approvals/authoring/publication require absent Academy schema and role acceptance. |
| `academy-partnerships` | Information/contact page separated in PR303. Actual partner approval/instructors/courses require Academy schema and genuine organisation acceptance. |
| `rewards` | New financial/reward obligations remain unapproved; no activation. |
| `account-obligations` | Retain explicit Owner mode and feature-specific acceptance; no automatic financial or security expansion. |

## Release outcome

PR303 is merged as50364471a6d0205647759705da572b118d262675 after all seven exact-head workflows passed. Deployment dpl_2L8BAhseY9pZ9jJz2YmnMUf7NdNN is READY on www.glohaus.shop. The public /academies information page was verified in the genuine signed-out production browser. The /cart authentication redirect remains enforced. Remaining runtime flags and stored Owner restrictions were not indiscriminately changed.


### Trainer intake boundary — integration only

The existing /academy/train page is a redirect, not training access. Removing operational acquisition checks only from GET/HEAD on this exact alias restores the catalogue link to /professional/academy. That page and the application API independently check the authenticated professional and ordinary browsing/intake permissions. POST and nested management paths remain operationally controlled. No change to enrolment, legacy receipts, publication, partner approvals, courses, invitation policy, Owner-only previews or payments. This change only matters in the integration release that introduces persistent route enforcement; current production already sends the alias to the professional intake. Marketing/discovery must not inherit paid checkout or authoring prerequisites. See tests/release-routes.test.ts and academy-browsing.test.ts.

No further flag removals are justified by a successful component render alone. For each remaining switch, use its row above and the named missing production evidence, not the status of the whole integration branch. Existing rights, reports, payouts and refunds remain governed by their original account and settlement rules.
