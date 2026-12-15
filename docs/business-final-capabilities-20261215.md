# Final business capabilities — development checkpoint

Production baseline: PR #272, commit 58dcd78f4b6d71e7ae1036ed97c8bff66270eb13. This follow-up is source implementation, not evidence of production completion.

| Area | Added source functionality | Remaining release/acceptance work |
|---|---|---|
| No-show protection | Explicit trusted-client settings, expiry, paid-visit eligibility, server policy/checkout validation; mandatory commission advance and full-payment safeguards | Native CI, migration, payment acceptance |
| Booking links | Existing personalised/service/QR/social links and consented source attribution reused | Authenticated desktop/mobile acceptance |
| CRM | Corrected customer-consented email/push/in-app rebooking channels; linked professional-recorded spending | Notification provider and authenticated acceptance |
| Waiting lists | Exclusive expiring holds, explicit claim/release, idempotency, serialized conflicts, checkout conversion; customer delivery preferences | Native concurrent-transaction CI and authenticated acceptance |
| Finance | Append-only manual receipts and void audit, known-balance settlements, external receipts with optional private contacts; separate Stripe and professional provenance | Authenticated/payment reconciliation acceptance |
| Analytics | Forward-only actual capacity revisions including working hours, breaks, blocks, buffers, external busy intervals; unknown/stale coverage; reviewed actual retained income; manual receipt summaries | Migration starts observation; authenticated/report acceptance |

## Financial and privacy boundaries

Trusted status never waives existing platform commission, customer booking fee or mandatory full-payment rules. A commission-covering service advance remains payable; zero-advance financial contracts are not introduced. All eligibility is rechecked server-side. Existing policy versions, prices, Stripe credentials and fee rates are unchanged.

Manual receipts represent amounts the professional confirms they actually received. They do not create Stripe payments, journal credits, platform-fee adjustments or refund authority. Unknown refunded/disputed allocation cannot silently become settled. Voiding preserves the original audit record. Private contact selection is owner-scoped.

Capacity observations contain busy intervals, not external appointment titles or personal information. History before recording and stale external-calendar intervals remains explicitly unknown. Repeated unchanged observations extend only valid freshness coverage; gaps are never backfilled.

All new tables force RLS. Narrow existing application workers own private procedures. Suite writes and booking changes remain behind application/database release gates. No public activation, provider sends, real payments or manual acceptance are authorised by fixtures.

## Release order and rollback

Run full automatic checks and native PostgreSQL concurrency CI; apply the new migration with checksum to the isolated project; verify privileges and advisors; apply production migration; merge and verify Vercel production SHA, aliases, logs and closed gates. None of those hosted release steps is claimed by this checkpoint.

Keep gates closed for rollback, retain immutable receipt/observation history, and return the app to the PR #272 production deployment. Never edit applied migrations or delete genuine records. Final provider, manual and Stripe sandbox acceptance remain paused by owner instruction.
