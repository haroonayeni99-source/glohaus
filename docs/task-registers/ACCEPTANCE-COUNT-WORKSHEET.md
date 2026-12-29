# Frozen-scope acceptance count worksheet

This is an auditable count of the explicitly enumerated slices below, not an estimate of total project effort or a claim that the entire approved register is captured. Do not average these percentages into “website completion”. Scope, size and risk differ. Evidence comes from the current authoritative sections of COMPLETION.md, the linked feature records and scoped tests. Historical superseded statements do not override current release restrictions.

**Source:** S = implemented with focused isolated checks; P = partially implemented; ? = sufficient current evidence absent. **Production:** V = a genuine production journey is recorded for this exact criterion; U = production acceptance is unverified. U does not mean broken, absent or zero implementation. An enabled feature, preview, unit test or commit alone is not V. Operational percentages below mean documented acceptance coverage, not estimated business readiness.

| Section | Source S / denominator | Partial / unknown source | Genuine production V / denominator | Unverified production |
| --- | --- | --- | --- | --- |
| Academy | 6/6 = 100% | 0 / 0 | 1/6 = 17% | 5 |
| Owner/Admin | 6/6 = 100% | 0 / 0 | 2/6 = 33% | 4 |
| Private digital delivery | 3/3 = 100% | 0 / 0 | 0/3 = 0% accepted | 3 |
| Portfolio/public media | 3/4 = 75% | 0 / 1 | 0/4 = 0% accepted | 4 |
| Optional reminders | 5/5 = 100% | 0 / 0 | 0/5 = 0% accepted | 5 |
| Refunds/wallets/finance | 6/6 = 100% | 0 / 0 | 0/6 = 0% accepted | 6 |
| Calendar/provider integrations | 5/5 = 100% | 0 / 0 | 0/5 = 0% accepted | 5 |
| Production recovery | Not a source-code percentage | Four external/verification milestones | 0/4 = 0% evidenced | 4 |

A source percentage of 100% means only these named capabilities have implementation and focused checks. Final integrated CI/build, genuine identities, real provider behavior, reviewed migrations, legal readiness or payment acceptance may remain. It does not mean “ready to activate”. The scope below intentionally keeps unresolved broader outcomes visible.

## Counted criteria

| ID | Exact criterion | Source | Production | Evidence / remaining dependency |
| --- | --- | --- | --- | --- |
| A1 | Public Academy catalogue browsing without fictional listings | S | V | COMPLETION public browsing release; recorded signed-out mobile/desktop/theme checks |
| A2 | Professional/trainer/organisation decision workflow and notifications | S | U | Unified application SQL/workbench tests; migration and genuine approval acceptance pending |
| A3 | Approved individual trainer course authoring and correct-profile publication | S | U | Isolated application/publication suites; genuine approved trainer journey pending |
| A4 | Organisation instructor management and publication eligibility | S | U | Instructor/organisation suites; genuine organisation acceptance pending |
| A5 | Separate recognition and private attendance/completion certificates | S | U | Recognition/certificate suites; real eligible learner/certificate acceptance pending |
| A6 | Learner reviews, trainer response, public projection and reporting | S | U | Review follow-up/API suites; genuine learner journey pending |
| O1 | Exclusive Owner access with MFA | S | V | Current register records genuine MFA/Owner dashboard inspection |
| O2 | Exact existing application lookup and factual case/history display | S | V | PR300 deployed; current Owner evidence for Luxe reference 0de55c48-7261-45e4-8a83-592f72f68abe; comments are not decisions |
| O3 | Functional application actions with explanations and revision/audit history | S | U | Decision suites; no real case decision performed or claimed |
| O4 | Delegated permissions, provider-session checks and immediate revocation | S | U | Boundary/session/permission suites; activation/coverage switches OFF; genuine delegated acceptance pending |
| O5 | Admin invitations and acceptance with MFA | S | U | Invitation/notification tests; genuine invited admin journey pending |
| O6 | Owner-only full-window activity and employee performance | S | U | Performance/attempt audit suites; live legacy-only display does not verify new migration-dependent reporting |
| D1 | Account-bound private static-PDF upload and validation | S | U | Digital upload/controller/PDF checks; production role/storage acceptance pending |
| D2 | Purchased buyer-only delivery and missing-object privacy | S | U | Digital delivery tests; no live paid purchase/download claimed |
| D3 | Delivery replay and refund/ownership restrictions | S | U | Digital delivery SQL/controller tests; real provider/reconciliation acceptance pending |
| P1 | Reviewed profile/cover/portfolio still-image publication | S | U | Profile-media SQL/controller suites; recovery/role acceptance pending |
| P2 | Consent withdrawal and immediate byte/publication denial | S | U | Profile-media/photo suites; genuine withdrawal journey pending |
| P3 | Consent-reviewed uploaded Academy portfolio video publication | S | U | Four focused video checks and eight affected media checks passed; private intake, Owner review, playback, callback replay and withdrawal implemented. Remote URLs remain private. Hosted upload/webhook/playback acceptance pending. |
| P4 | Public Instagram/TikTok portfolio operation after provider approval | ? | U | Existing imports/demo evidence is separate; public provider approval and current source acceptance not certified here |
| R1 | Named customer consent and customer intervals | S | U | Current business/reminder suites; existing customer interface preserved |
| R2 | Owner/professional controls and owned service interval overrides | S | U | Control API and service-ownership tests; OFF flags; browser fixture script not yet accepted locally |
| R3 | Latest paid completed visit, refund/dispute/complaint exclusions and quiet hours | S | U | Reminder eligibility/London DST checks |
| R4 | Repeated global unsubscribe, named withdrawal and pending-job suppression | S | U | Reminder SQL tests; no actual email/unsubscribe round trip claimed |
| R5 | Booking dedup, Owner stop and reserved daily/monthly caps | S | U | PGlite cap/stop check passed; true concurrent PostgreSQL sessions require native CI result; no sender activation |
| F1 | £50 cumulative original-booking/order and £150 daily admin authority | S | U | Authority/reservation/native suites; caps do not establish refund eligibility policy |
| F2 | Canonical refund processor request/result/replay paths | S | U | Booking/product/Academy processor suites; genuine provider acceptance absent |
| F3 | Resolution Centre complaint holds and settlement restrictions | S | U | Marketplace hold/resolution suites; genuine production settlement acceptance pending |
| F4 | Wallet/ledger/payout and common source/bank reconciliation | S | U | Prospective immutable service/product/Academy allocation, exact bank evidence report, Owner/API UI and cancellation restoration implemented. Seven SQL and three API checks pass. Ambiguous historical sources stay unconfirmed; native and genuine provider/production acceptance pending. |
| F5 | Private financial reports, exports and truthful retry behavior | S | U | PR301 retry release deployed; signed-in report acceptance remains pending |
| F6 | Explicit Owner evidence-bound partial/post-shipment product/service remedy mechanics | S | U | Nine DB, eight controller and three processor checks passed; Owner interfaces, capture guards, namespaced provider callbacks and resolved-hold settlement are implemented. Automatic return eligibility still needs separately specified policy and is not inferred from authority caps. |
| C1 | Google selected-calendar OAuth/refresh/sync controls | S | U | Final launch/readiness record; actual app consent/provider acceptance pending |
| C2 | Outlook ownership/ETag/conditional export and sync safeguards | S | U | Final launch/readiness source record; actual Graph acceptance pending |
| C3 | Read-only encrypted private ICS imports and stale-calendar handling | S | U | Calendar subscription checks; genuine authorised feed acceptance pending |
| C4 | Revocable one-way Apple/ICS subscription feed | S | U | Source/feed checks; real Apple client acceptance pending |
| C5 | Instagram/TikTok callback/import/disconnect safeguards | S | U | Existing integration readiness source/tests; provider approvals and real accounts pending |
| B1 | Secure privileged hosted credential binding and execution route | n/a | U | Recovery investigation has not established the complete authorised route |
| B2 | Encrypted complete database/Auth/config/media capture with key custody | n/a | U | No genuine complete capture established; never put credentials/dumps in chat |
| B3 | Fresh isolated restore with outbound jobs/payments safely disabled | n/a | U | No genuine restoration verification established |
| B4 | Integrity/access/media verification and recorded migration release approval | n/a | U | Depends on B1–B3; no migration bypass or paid resource authorised |

Broader booking/calendar/marketplace/social/UI requirements outside these enumerated slices remain in COMPLETION.md and INDEPENDENT-WORK.md. They are not silently counted complete. External decisions must remain distinct: (1) recovery authentication/secure hosted execution, (2) provider consent/approval, (3) any unspecified refund outcome policy, (4) any new price/commission or paid resource. No 25%/15% commercial split is authorised by this worksheet.
