# Delegated administrative permission inventory

Source inventory recorded 27 December 2026. This documents the operational branch, not production activation. Delegation, session enforcement, coverage certification, new refund processors and recognition/certificate release switches remain subject to their existing release gates. No switch is enabled by this inventory.

## Boundaries and remaining verification

Every API under `/api/v1/admin` and `/api/admin` enters an authenticated account boundary. `withOwner` requires the database Owner role and fresh MFA. When all three delegation switches are enabled, `withAdmin` rejects non-Owner accounts: unmapped legacy features remain available to Owner and do not silently become delegated capabilities. `withAdminCapability` checks a specific live database grant before its callback. `withAccount` checks admin provider sessions on general account routes when session enforcement is enabled, so changing the route prefix does not exempt a delegated admin from session revocation.

`ADMIN_PERMISSION_COVERAGE_VERIFIED` must remain OFF until hosted genuine account/session journeys and endpoint/RPC coverage have been independently verified after guarded migrations. This source audit and isolated tests are not that certification. Browser client permissions are never authority. Raw Supabase authenticated/anonymous clients have no execution rights on the privileged `beauty_app` RPCs; the web runtime uses trusted identity context, MFA and scoped guards. Worker entry points use separate fixed credentials and worker-only SQL roles rather than browser admin grants.

## Explicitly delegated operations

| Permission | HTTP entry points and database enforcement | Retained limits |
| --- | --- | --- |
| `applications.view` | `/api/v1/admin/workspace`, `/api/v1/admin/applications/[id]`; `admin_application_overview`, `admin_application_case` | Recognized application types; private Owner notes filtered; evidence withheld without `documents.review` |
| `professionals.approve`, `professionals.suspend`, `trainers.approve` | `/api/v1/admin/applications` enters `applications.view`; `owner_decide_application` separately checks the actual application type and decision via private `require_application_reviewer` | View permission alone cannot decide. Suspension/revocation separate; self/Owner targets denied; revisions, evidence, audit and notifications retained |
| `courses.manage` | `/api/v1/admin/courses`; `admin_course_overview`, `academy_manage` publication branch/private `require_course_reviewer` | Trainer/instructor approval, course recognition, safety checks and current revision required. Trainer verification and general case resolution stay Owner-only |
| `certificates.review` | `/api/v1/academy/recognition` decision branch and `/api/v1/academy/certificates` revocation branch; `academy_recognition_action`, `owner_revoke_academy_certificate`, scoped list RPCs | Provider submission and eligible learner issuance remain account-bound. Reviewer cannot decide self/Owner records. Immutable issued certificate snapshots retained |
| `enquiries.manage` | Staff GET `/api/v1/support/[id]`, PATCH `/api/v1/admin/support/[id]`; `support_case`, `admin_support_case_action`, `admin_set_support_status` | Applicant token paths explicitly use non-staff access; material staff decisions require meaningful explanation |
| `documents.review` | Staff GET `/api/v1/support/[id]/evidence/[fileId]`; `support_evidence_path` | Private blob fetched only after authorisation; token path remains exact-case applicant access |
| `content.moderate` | `/api/v1/admin/manage`: post, review, reviewResponse only; `admin_moderate_post`, `admin_moderate_review`, `admin_moderate_review_response` | Material reason required; arbitrary account status and professional-trust changes remain Owner-only under delegation |
| `complaints.manage` | `/api/v1/admin/manage`: report only; `admin_resolve_safety_report` | Safety report status, not wallet movement or general financial resolution |
| `refunds.authorise` | `/api/v1/admin/refund-appeals` only with authority gate; `/api/v1/admin/product-refunds`; `/api/v1/admin/academy-refunds`; corresponding authority RPCs | Separate processor gates, exact payment sources, cumulative booking and daily admin reservations. This permission never changes fees, payout configuration or access grants |

New administrative mutations enter meaningful-explanation enforcement with `material=true`; application decisions enforce the actual decision-specific scope and explanation inside SQL. Owner continues to use existing audited business rules. Admin invitations, grants, fee configuration, settings, global activity and performance remain Owner-only.

## Exact protected HTTP surface

The table lists direct RPC call names visible in each route. Routes that call repository helpers retain those helpers' database checks; the direct call column is not a complete transitive SQL call graph. Mixed account/public routes are included because their privileged action branches must remain protected. Existing participant/token paths do not acquire staff rights.

| Route | Methods | Guard and explicit capabilities | Direct database function calls |
| --- | --- | --- | --- |
| `/api/academy/photo-review/[id]` | GET | withOwner | `academy_photo_private_path` |
| `/api/academy/photos` | GET, POST | withOwner | `academy_photo_decision`, `academy_photo_list`, `academy_photo_register`, `academy_photo_upload_access` |
| `/api/admin/academy/settlements` | POST | withOwner | `academy_prepare_refunds`, `academy_settlement` |
| `/api/health/runtime` | GET | withAdmin | Repository helper; see scope notes |
| `/api/homepage-media` | GET | withOwner | Repository helper; see scope notes |
| `/api/v1/academy/certificates` | POST | withOwner, withAdminCapability; `certificates.review` | `academy_issue_certificate`, `owner_revoke_academy_certificate` |
| `/api/v1/academy/recognition` | POST | withOwner, withAdminCapability; `certificates.review` | `academy_recognition_action` |
| `/api/v1/academy/reviews` | POST | withOwner | `academy_review_action`, `report_academy_review` |
| `/api/v1/academy` | GET, POST | withOwner | `academy_case_message`, `academy_manage`, `academy_overview`, `academy_public_catalogue` |
| `/api/v1/admin/academies` | POST | withOwner | `owner_academy_action` |
| `/api/v1/admin/academy-refunds` | POST | withAdminCapability; `refunds.authorise` | `academy_authorise_refund` |
| `/api/v1/admin/access` | GET | withAccount("admin") | Repository helper; see scope notes |
| `/api/v1/admin/activity` | GET | withOwner | Repository helper; see scope notes |
| `/api/v1/admin/applications/[id]` | GET | withAdminCapability; `applications.view` | `admin_application_case` |
| `/api/v1/admin/applications` | POST | withOwner, withAdminCapability; `applications.view` | `owner_decide_application` |
| `/api/v1/admin/arrival` | GET, POST | withOwner, withAdmin | `admin_arrival_correction`, `admin_arrival_overview`, `admin_arrival_resend`, `owner_arrival_settings` |
| `/api/v1/admin/booking-fee` | POST | withOwner | `set_financial_fee_rule` |
| `/api/v1/admin/categories` | POST | withAdmin | `admin_upsert_category` |
| `/api/v1/admin/commission` | GET, POST | withOwner | `owner_commission_action` |
| `/api/v1/admin/commission/simulate` | POST | withOwner | `owner_simulate_commission_rule` |
| `/api/v1/admin/courses` | GET, POST | withAdminCapability; `courses.manage` | `academy_manage`, `admin_course_overview` |
| `/api/v1/admin/founding-programme` | POST | withOwner | `owner_programme_action` |
| `/api/v1/admin/homepage-media/categories` | POST | withOwner | `owner_set_homepage_categories`, `owner_set_homepage_category_images` |
| `/api/v1/admin/homepage-media` | POST | withOwner | `owner_set_homepage_media` |
| `/api/v1/admin/homepage-media/upload` | POST | withOwner | Repository helper; see scope notes |
| `/api/v1/admin/journey-routing` | GET, POST | withOwner, withAdmin | `admin_journey_routing_overview`, `owner_journey_routing_settings` |
| `/api/v1/admin/labels` | PUT | withAdmin | `admin_set_label` |
| `/api/v1/admin/manage` | POST | withAdmin, withAdminCapability; `complaints.manage`, `content.moderate` | `admin_moderate_post`, `admin_moderate_review`, `admin_moderate_review_response`, `admin_resolve_safety_report`, `admin_set_professional_trust`, `admin_set_user_status` |
| `/api/v1/admin/management` | POST | withOwner | `owner_invite_admin`, `owner_revoke_admin_invitation`, `owner_set_admin_access` |
| `/api/v1/admin/marketing` | POST | withOwner | `owner_create_feature_request`, `owner_launch_marketing_preset` |
| `/api/v1/admin/owner` | POST | withOwner | `owner_set_privileged_role`, `owner_set_staff_permissions` |
| `/api/v1/admin/owner-account` | POST | withOwner | `owner_finish_auth_cleanup`, `owner_remove_account`, `owner_set_account_visibility`, `owner_set_user_restriction` |
| `/api/v1/admin/payout-reconciliation` | GET |  | Repository helper; see scope notes |
| `/api/v1/admin/performance` | GET | withOwner | Repository helper; see scope notes |
| `/api/v1/admin/policies` | GET, POST | withAdmin | `admin_policy_action` |
| `/api/v1/admin/product-categories` | POST | withAdmin | `admin_upsert_product_category` |
| `/api/v1/admin/product-refunds` | POST | withAdminCapability; `refunds.authorise` | `admin_product_refund_with_authority`, `apply_product_order_refund_result`, `record_product_order_refund_finance` |
| `/api/v1/admin/professional-activity` | GET, POST | withOwner, withAdmin | `owner_professional_activity_action` |
| `/api/v1/admin/professional-commission` | POST | withOwner | Repository helper; see scope notes |
| `/api/v1/admin/profile-examples` | PUT | withOwner | `owner_set_profile_examples` |
| `/api/v1/admin/quality-control/ci-status` | GET | withOwner | Repository helper; see scope notes |
| `/api/v1/admin/quality-control/health` | GET | withOwner | Repository helper; see scope notes |
| `/api/v1/admin/refund-appeals` | POST | withAdmin, withAdminCapability; `refunds.authorise` | `apply_refund_result`, `record_booking_refund_finance`, `resolve_refund_appeal`, `resolve_refund_appeal_with_authority` |
| `/api/v1/admin/releases/audit` | GET | withOwner | `owner_release_audit_page` |
| `/api/v1/admin/releases/invitations` | POST | withOwner | `owner_release_invitation` |
| `/api/v1/admin/releases` | GET, POST | withOwner | `owner_release_overview`, `owner_set_release_mode` |
| `/api/v1/admin/service-safeguards` | GET, POST, PATCH | withOwner | `owner_regulatory_overview`, `owner_review_body_art_age`, `owner_set_regulatory_clearance` |
| `/api/v1/admin/shop-fee` | POST | withOwner | `set_financial_fee_rule` |
| `/api/v1/admin/site-status` | POST | withOwner | `owner_set_public_site_enabled` |
| `/api/v1/admin/social-sync` | GET, POST | withOwner | `owner_social_sync_overview`, `owner_social_sync_settings` |
| `/api/v1/admin/support/[id]` | PATCH | withAdminCapability; `enquiries.manage` | `admin_support_case_action` |
| `/api/v1/admin/support/mail` | GET, POST | withOwner | `owner_queue_support_mail`, `owner_support_mail_overview` |
| `/api/v1/admin/support/operations` | GET, POST | withOwner | `owner_support_operations`, `owner_update_support_operations` |
| `/api/v1/admin/taxonomy` | POST | withAdmin | `admin_update_taxonomy` |
| `/api/v1/admin/workspace` | GET | withAdminCapability; `applications.view` | `admin_application_overview` |
| `/api/v1/payment-complaints` | GET, POST, PATCH | withOwner | `open_my_payment_complaint`, `owner_release_payment_hold`, `payment_complaint_cases` |
| `/api/v1/resolution-centre` | GET, POST | withOwner | `marketplace_resolution_message`, `marketplace_resolution_messages`, `marketplace_resolution_overview` |
| `/api/v1/support/[id]/evidence/[fileId]` | GET | withAdminCapability; `documents.review` | `support_evidence_path` |
| `/api/v1/support/[id]` | GET, POST | withAdminCapability; `enquiries.manage` | `reply_support_case`, `support_case` |

## Isolation evidence and remaining scope

`tests/delegated-route-boundaries.test.ts` calls the real HTTP handlers and shared guard with a verified non-Owner account. Twelve mapped read/write/download entry paths refuse a missing grant before protected SQL or private blob access; the same paths refuse an expired MFA/revoked-session boundary before verified SQL context. New workspaces refuse each incomplete activation-gate combination. Legacy professional-trust and arbitrary user suspension stay fail-closed for delegated admins. Database suites separately cover decision-specific scopes, self/Owner protection, private evidence, concurrency/revisions, immutable certificates, immediate grant revocation and provider-session cutoff.

No additional genuine bypass was found in this pass. No legacy Owner-only endpoint was expanded simply to make it accessible to delegated admins. Remaining activation work is genuine hosted user/MFA/session verification, transitive RPC grant/role confirmation against the recovered production schema, and all feature-specific release evidence. Failed-attempt logging is a separate OFF-by-default feature and cannot replace authorization.
