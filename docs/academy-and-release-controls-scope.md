# Academy and owner release controls — staged implementation scope

**Status:** initial policy evaluator, restricted owner-only Academy catalogue route and test coverage; no operational release-control settings dashboard, course submission, persistence, payments, public activation or production deployment in this change. The pure policy does not replace existing authorization or safety gates.

## Priorities

1. Preserve existing core marketplace, bookings, professional business tools, live contracts and all existing release restrictions. Continue the independent calendar work in PR #284; do not fold it into this expansion.
2. Add Owner Feature & Release Controls, using existing verified Owner access and audit patterns.
3. Complete Academy partnerships and the course marketplace, reusing/reviewing the existing cohort-management draft PR #200 rather than duplicating it. Separate a partner introduction from approval of a trainer or course.
4. Tattoo artistry and body piercing are selectable professional service specialities, not separate marketplaces. Reuse existing category and regulatory safeguards, including the inactive tattoo category. Add piercing-specific local registration/licence, insurance, hygiene and age checks. Do not auto-approve a provider or open categories. No courses involving practical invasive procedures on live people in the initial Academy scope. Teeth whitening stays restricted to authorised dental professionals; no expansion of injectables, lasers or high-risk procedures.
5. Defer new work on the founding professional programme, referrals/ambassadors, loyalty, live broadcasting, reels/discovery and team/multi-location. Preserve existing functionality; do not change unrelated states or delete anything.

## Owner release controls

Persist a closed-by-default state for each explicitly integrated feature, with verified Owner-only writes, existing step-up verification and a mandatory audit reason, actor, timestamp, previous value and new value. Separate display state from legal/provider/acceptance readiness; an owner selection cannot override a failed gate.

- Hidden: no public discovery or new transactions.
- Coming soon: an optional accurate teaser, no course availability, booking or payment.
- Owner only: isolated testing, no real transactions or provider side effects.
- Invite only: explicit eligible account allowlist and independently approved readiness before real activity.
- Public: approved readiness and existing eligibility/authorization required before new activity.
- Paused: stop new activity, continue servicing already-authorized bookings, refunds, balances, chargebacks, payouts and other existing obligations where safe and lawful.

Apply the policy on the server at discovery/listing, route, API, checkout and worker entry points, not just navigation. The pure evaluator in this PR is a starting layer only. Persist state, audit access, build the dashboard using the existing design, apply cache invalidation after changes, and test missing data, concurrent writes, unauthorized access, direct URLs, paused obligations, and failure modes before activation. Public readiness prerequisites are separate, current and verified. No paid feature-flag service is required.

## Academy marketplace and partnerships

The initial subject catalogue is at `/admin/academy` (Owner-only with existing MFA and role checks): braiding/protective styling, non-chemical hair and wig styling, mannequin-based barbering foundations, nail art on practice tips, non-invasive makeup, beauty business and content creation. These are 21 eligible draft topics, not real course listings or approval. No practical invasive training, gel/acrylic systems, cuticle/e-file work, glues or chemical treatments in the initial scope. Verify venue-specific licensing and actual course activities before approval, especially London manicure/special-treatment requirements. Category allowlisting does not certify any particular course. The initial catalogue and filters passed 221 native Node policy/filter assertions; Vitest, CI and browser verification remain pending.

- Trainer-owned independent course listings reviewed by GLOHAUS; no representation as an awarding body or trainer.
- Offer verified labels distinguishing practical experience, attendance certificates, private industry accreditation and regulated qualifications. Formal qualification is not a blanket requirement for low-risk courses; verify claims, relevant competence, insurance, venue, safeguarding, descriptions and procedures.
- Owner-managed partnership review, scoped trainer onboarding, capacity, timetable, price, venue, learning outcomes, suitability/risk disclosure, waitlist, booking records, cancellations, attendance and disputes. No automated contact or new partner accounts without an authorised workflow.
- Learner agreement and course-specific risk information before booking; additional informed consent before practical activities as appropriate. Trainer agreement before listing. Store immutable terms versions, acceptance time and identity; retain the original version for existing bookings. Legal review required before launch; no waiver of statutory rights or negligence liability.
- Initially 18+ learners and providers. Record and resolve issues with an owner moderation workflow. No public activation before acceptance tests and appropriate legal/insurance/provider review.

## Academy payments — agreed commercial requirements, not activated

Every Academy payment must be processed through GLOHAUS's approved Stripe integration. Preserve existing service booking, product, deposit and financial rules. No live credential changes, real charges or paid services.

- Full payment at booking.
- Klarna where eligible and approved for the actual marketplace/use case. Provider approval, price/fee disclosure, consumer eligibility and payment finality verified before offering it.
- Optional deposit with the outstanding amount due no later than 24 hours before the scheduled course starts. Record the absolute deadline from the course start in Europe/London, handling daylight saving. Bookings at or inside that deadline require full payment (or approved eligible Klarna), not a deposit. No assumed permission for automatic future card charges.
- Send consent-appropriate payment reminders before the deadline (suggested seven days, 72 hours and 48 hours, skipping past times).
- Reconcile payment status with Stripe/webhooks before releasing a reservation. Exactly-once/idempotent processing and atomic capacity changes. Handle processing/in-flight payments, changes to course times and cancellations without double booking or double charges. If the final balance is not paid in time, cancel the reservation, notify both parties and release the seat; assess lawful, reasonable retention under the applicable terms and consumer rights. No automatic blanket non-refundable deposit. Refund any amount not legitimately retained. Never confiscate money solely because of a provider outage or an unresolved payment.
- GLOHAUS-generated bookings: 25% platform commission; verified trainer-generated bookings: 15%. Snapshot server-verified source and basis at checkout. Apply once against what is actually retained/paid, account for refunds and reversals proportionally, and show the trainer's and platform's share separately. No modification to service commissions. Define tax, payment processing fees, deposit limits and payout/chargeback responsibilities before activation; no silent assumptions.
- Stripe-controlled payouts only, no informal escrow or use of the owner's personal/business bank account to hold third-party funds. Reconcile ledger, cancellations, disputes, refunds and payouts. No payment enablement before isolated Stripe acceptance and legal review.

## Acceptance

Full typecheck, lint, automated and security tests, clean build, migration and rollback verification in isolation, and signed-in browser journeys on mobile/desktop. Cover course browsing, trainer onboarding, approval/revocation, legal agreements, all payment paths, payment deadline/timezone, refunds and disputes, policy/auth separation, payment idempotency, misuse of referral links, and existing-booking continuity. Verify production only after authorised deployment; existing activation restrictions remain until all prerequisites pass.
