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
