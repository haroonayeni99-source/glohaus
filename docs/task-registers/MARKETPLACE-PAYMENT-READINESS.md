# Marketplace payments: current release constraints

Checked 21 December 2026 through read-only Stripe account metadata and the current repository. No live Stripe settings or money movement changed.

## Actual account findings

The platform has active card-payment and transfer capabilities. Two UK Express-style recipients exist: one has active transfers and one has inactive transfers. Both report application-paid fees and application responsibility for payment losses. Recipient capability and account standing must be checked again at the actual operation.

The platform automatically pays out weekly on Monday, with a three-day delay. Delaying a connected-account transfer does not prove the corresponding money stays in Stripe. The new flows must remain closed until platform bank payouts preserve provider liabilities, complaint holds, refund liabilities and an appropriate operating reserve. A wallet label is not funds segregation. No payout schedule was changed.

The code uses platform charges and separate transfers, retaining commission through transfer arithmetic. The three checkout paths now share the PaymentIntent builder without changing their existing metadata or quotes. Shared prospective eligibility rules cover service completion +24h, physical confirmed delivery +48h, digital verified access +24h, and Academy final session +24h with completion evidence. These rules are not yet a replacement for every existing settlement path.

## Refund and chargeback funding

The required operating model is for GLOHAUS to fund customer refunds and chargebacks it owes from its own available operating capital, independently of provider recovery. A provider reversal failure records a shortfall; it must not become a reason to defer the customer refund. The implemented Academy refund engine attempts recovery but still initiates the original-method refund when recovery fails. Processor balance or processing failures require immediate operational escalation and supported prefunding. No reserve amount, prefunding route or sufficient reserve balance has been verified. Do not represent one as established.

Do not automatically recover shortfalls from unrelated future provider earnings until the relevant contractual permission, payment setup and accounting are verified. The new code records recovery status; it does not create a new right of recovery. Instant payouts are excluded from the new Academy implementation.

## Genuine acceptance still required

Update 22 December: an anonymous claimable Sandbox provided a partial alternative without touching the live connection. Actual GBP test payment, partial refund, duplicate idempotency and full refund passed through Stripe. It is US-based, expires 29 December and its restricted key rejects Connect account creation and balance reads. These are processor primitive proofs only; the UK Connect and hosted application acceptance below still require authorised access. The reproducible script is scripts/check-stripe-sandbox-primitives.mjs. See [Stripe's claimable Sandbox description](https://stripe.dev/blog/claimable-sandboxes-frictionless-stripe-accounts-for-agents) and [Sandbox documentation](https://docs.stripe.com/sandboxes).

Only the live account is connected to this session. No real-money test is authorised. Add the existing GLOHAUS Sandbox through the Stripe connection manager, securely configure test keys and webhook signing in isolated QA, and verify a transfer hold in Stripe. Repeat-event, partial/full refund, near-release complaint, timeout and failed-recovery tests currently include database tests and processor simulations; these are not Stripe acceptance.

The isolated project currently has no Owner account. Do not grant Owner to an arbitrary QA account. The existing branch runtime login was renewed without a password change to 29 December 2026 23:59:59 UTC; its sole beauty_app membership and non-superuser/non-bypass status are preserved. Genuine hosted Owner, learner, trainer and organisation acceptance must use correctly scoped, current isolated bindings and authorised accounts.

## Remaining implementation

- A gated, paginated Resolution Centre now indexes existing service/product/Academy cases with participant and Owner checks. Shared evidence and independent Owner evidence requests now work across the existing cases. Account-bound service/product complaint intake, Owner-only reasoned hold resolution, automatic release blocking and bounded wallet authorisation encumbrances are implemented and isolated-tested in migration 20261227174700; activation remains gated OFF. These are not provider disputes or bank recovery. Legacy payouts without source attribution cannot be encumbered against unrelated future income. Product full unshipped refunds now use the actual processor/ledger adapter and shared authority reservation; post-shipment returns, service/product partial-refund policy and source allocation remain separate unfinished integrations.
- Prospective physical confirmed-delivery +48h now runs through both settlement workers and the wallet, with immutable order/checkout policy versions and alternate-ledger enforcement in migration 20261227174800. Existing orders and older unpaid checkouts retain their legacy policy; no historical journal is rewritten. Digital private-file creation, paid-order asset snapshots, authenticated delivery/access evidence, checkout address handling and the +24h settlement path remain unfinished source integration, not an external authentication blocker.
- Academy bank-payout attribution and dedicated independent-trainer Connect onboarding are implemented in the isolated draft. Genuine Connect/payout acceptance and common source allocation/reconciliation across all marketplaces remain outstanding. Untagged manual payouts retain unconfirmed status; no amount-only attribution.
- Published-course rescheduling and multi-session management are implemented and applied to the isolated database. Verify all four journeys on a real isolated deployment, including new exact-head native concurrency checks.
- Complete actual Stripe Sandbox acceptance, qualified UK payments-perimeter/consumer-terms assessment, publishable operator details and required agreements before live activation.

## Primary references

- [Stripe separate charges and transfers](https://docs.stripe.com/connect/separate-charges-and-transfers): platform balance is responsible for fees, refunds and chargebacks; funds segregation is a separate capability.
- [Stripe transfer reversals](https://docs.stripe.com/api/transfer_reversals): supported reversals can fail when the recipient lacks sufficient balance.
- [FCA marketplace payment-services guidance](https://www.fca.org.uk/firms/consider-if-you-provide-payment-services) and [commercial-agent exclusion](https://www.fca.org.uk/firms/commercial-agent-exclusion-cae): Stripe integration alone does not determine the legal perimeter or establish an exclusion.
- [UK online and distance selling](https://www.gov.uk/online-and-distance-selling-for-businesses): cancellation information and statutory rights remain separate from provider earnings timing. Applicability, exceptions and actual contracts require review.

## Owner action links

- [Production Supabase](https://supabase.com/dashboard/project/tyycrmmczsgnowditnii): The local workstation/Mac/Terminal route is withdrawn. Follow the [hosted recovery findings](HOSTED-RECOVERY-INVESTIGATION.md): a securely bound backup-capable secret, authorised hosted native database transport, private encrypted archive/key custody and fresh isolated restoration are still required. No further local setup is assigned to the Owner. Never send credentials in chat. Production migration preflight stays blocked until genuine recovery proof exists.
- [Stripe Dashboard](https://dashboard.stripe.com/): select the existing GLOHAUS Sandbox and authorise it in the Stripe connector. Keep the live account connected and unchanged. This unlocks genuine processor acceptance.
- [Platform payout settings](https://dashboard.stripe.com/settings/payouts): review the payout/liquidity arrangement with Stripe before approving any change. No change is authorised by this report.
- [Vercel isolated Preview bindings](https://vercel.com/haroon-glohaus/glohaus1/settings/environment-variables): branch feat/glohaus-release-academy-20261220 must use the isolated Supabase project and current restricted app/payment logins, never production credentials. Do not post secret values.
