# GLOHAUS launch checklist

Updated 1 January 2027. Baseline: a71dee7c. Deadline: **31 January 2027**, sooner where safe.

Use only **Complete**, **In Progress**, **Blocked**, **Postponed**. Complete requires deployed, genuinely verified and usable functionality. A passing fixture or merged PR alone is insufficient. Each row covers the stated scope, not an implied entire marketplace.

Read this checklist and [approved decisions](APPROVED-DECISIONS.md) first. Read [rejected directions](REJECTED-DIRECTIONS.md) before changing behaviour. Consult [historical evidence](COMPLETION-HISTORY-2027-01-01.md) only for a relevant task; historical instructions do not override current decisions. Do not routinely reread the archive.

| Scope | Status | Remaining acceptance / next action |
|---|---|---|
| Public Academy browsing and partnerships | Complete | Preserve recorded genuine public production acceptance; catalogue is truthfully empty, not fictional. PR292/303 evidence in history. |
| Owner dashboard, applications and evidence | In Progress | PR323/324/326 deployed. Search, navigation, evidence viewer and recovery screens exist; genuine signed-in Owner evidence/navigation acceptance remains. Decision buttons explicitly inactive. |
| Operational approvals and trainer entitlements | Blocked | Recovery prerequisite below; then rehearse minimal schema, activate Approve/Decline/Request More Information/Suspend/Revoke, verify saved reasons, permissions, notifications and audit using genuine accounts. Existing Luxe reference remains 0de55c48-7261-45e4-8a83-592f72f68abe; never duplicate or assume approved. |
| Services and customer/professional bookings | In Progress | Finish genuine onboarding → service/availability → booking → changes/cancellation → messages/reviews/notifications acceptance; retain payment restrictions and existing approved designs. Read-error recovery deployed. |
| Products and customer/seller orders | In Progress | Finish physical/digital purchase-bound delivery, inventory/order management, cancellation/partial/post-shipment refunds and seller reconciliation. Reuse deployed error/retry checks; verify genuine role journeys without unauthorised real transactions. |
| Academy training and learner journeys | In Progress | Finish trainer/organisation/instructors → course draft/scheduling/publication on correct profile → learner/My Learning → certificates/recognition/reviews/responses. Test isolated functionality independently; schema activation needs recovery, payments separately need approved terms and acceptance. Navigation deployed, not entitlement activation. |
| Owner/Admin access, audit and release controls | In Progress | Verify delegated permissions, MFA, immediate revocation/session invalidation, mandatory reasons, exclusive Owner audit/performance and direct-route/API/worker enforcement. Preserve existing controls; no preview is operational acceptance. |
| Payments, wallets, refunds and financial management | In Progress | Complete safe processor/webhook/refund/hold/payout/reconciliation acceptance and reporting. Preserve £50 cumulative booking / £150 per-admin daily refund limits. No unverified live payments or unapproved commissions. |
| Production recovery | In Progress | Actual run53096116457 reaches SOURCE_SEQUENCE_RECHECK after export/header checks. Diagnose sequence drift versus query failure; preserve consistency checks. Complete encrypted destination readback, isolated full restoration, media/configuration coverage, retention and recurring backups before migrations. Existing key/storage custody is verified; do not repeat setup. |
| Repository privacy and security | In Progress | Historical bounded secret scan recorded; no comprehensive clearance implied. Preserve Vercel/apps/workflow access before private cutover. GitHub Free environment-secret compatibility still needs a secure solution. Do not broaden credential scope or buy a plan silently. |
| Google / Outlook calendars | In Progress | Existing credentials and multi-calendar code; genuine consent, combined busy availability, event changes/cancellation, duplicates, reconnect/disconnect remain. Activate independently after acceptance. |
| Apple-compatible calendar | In Progress | Verify supported ICS download/subscription/import, privacy, refresh/revocation in genuine clients; never claim two-way Apple sync. |
| TikTok | In Progress | Existing approved app and production credentials retained; genuine production connect/reconnect/import/refresh/play/disconnect acceptance still required. Keep clear direct-link fallback for provider-restricted embeds. Public connections stay off until accepted. |
| Instagram | Postponed | Meta rejected instagram_business_basic; no resubmission verified. Genuine new English-captioned end-to-end recording remains required; keep secondary. |
| Website-wide launch acceptance | In Progress | Complete customer/professional/trainer/partner/Admin/Owner journeys, mobile/desktop and both themes, auth, accessibility, notifications, legal/provider and financial release requirements. No fictional public records. |

## Current evidence and next execution

- Production: https://www.glohaus.shop. PR324 merge cae21a6e and PR326 merge e7cc2a73; production dpl_7T2cKv3xNWBaoe9ieN9Sa7BmcEYQ READY/custom domain assigned. Eight and six exact-head workflows respectively passed; focused tests22 and7, lint/type/build passed. Genuine signed-out application protection and catalogue verified; authenticated changed interactions remain unverified.
- Work independently: complete role acceptance where authenticated access exists; resolve recovery sequence handling; finish marketplace/backend integration and isolated tests in parallel with migration restrictions. Engineering work is not an external blocker merely because unfinished.
- [Owner dependencies](OWNER-ACTION-REQUIRED.md) contains personal actions only. No further password reset, local Mac setup or TikTok credential-storage consent is requested.
- [Developer handover](INDEPENDENT-WORK.md) defines branch ownership and evidence reuse. Append concise changed facts here; keep long logs in PRs/artifacts and historical reports outside this checklist.

### Active customer booking navigation assignment — 1 January 2027

- **Owner:** GitHub Copilot, branch `feature/customer-account-navigation`.
- **Claimed code paths:** `src/app/account/page.tsx` and one focused account-navigation test.
- **Trigger and acceptance:** the approved customer account advertises rebooking, but `/account/rebooking` and `/waiting-list` have no direct dashboard access. Add direct, role-protected account-dashboard shortcuts while preserving existing groupings and all routes.
- **Dependencies and boundaries:** no Academy, product checkout, provider, database migration, financial or production work. Existing rebooking and waiting-list API/database behaviour remains unchanged.

## Integration acceptance — 1 January 2027

- Complete: original TikTok sandbox restored after explicit Owner Terms/Privacy approval. Genuine Connected status and successful sync at15:55 London verified. Reuse previous import/playback/disconnect evidence; no repeated sandbox acceptance suite or public publication.
- Blocked: existing private production QA account authenticated securely. Actual production-app reconnect reaches GLOHAUS (not Sandbox), with the same profile-info/public-video scopes; Continue requires separate Terms/Privacy acceptance, not yet approved. Automatic renewal of its old stored connection still requests reconnection. Public TikTok activation remains off pending real production connection/import/refresh/play/disconnect and scheduled-refresh acceptance.
- In Progress: on existing QA, Apple-compatible private subscription issuance and revocation both saved successfully. Secret URL never published. Actual ICS readback, booking changes/cancellations and Apple-client refresh acceptance remain unfinished; no two-way claim.
- Blocked: Google private QA OAuth reached the existing signed-in Google account and the actual permission screen. It requests calendar-list and all-calendar event read access. No access granted; Owner explicitly prohibits additional consent without approval. Public verification remains separate from invited test-account consent.
- In Progress: added only the existing QA professional to MICROSOFT_CALENDAR_TEST_PROFESSIONAL_IDS in production without overwriting any existing variable (create/upsert=false). Credentials and public enable flags unchanged. Requires deployment and actual OAuth/sync/conflict acceptance; not operational merely because configured.
- In Progress: Meta's previous genuine feedback/review evidence retained; required actual captioned recording/resubmission unfinished. No fake recording or new submission, new scopes, purchase, migration or public/payment activation. Restored GLOHAUS professional sessions through secure Passwords, not database impersonation.
