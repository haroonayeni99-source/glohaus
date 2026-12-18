# GLOHAUS legal/privacy implementation audit — 18 December 2026

Scope: production PR #279, commit 019fd57bf3f78ccea483f5a334be633b5c2077b8. This is an evidence-based implementation and legal-readiness review, not a solicitor's opinion or certification of compliance. Owner confirmed Haroon Ayeni trading as GLOHAUS, sole trader; no company entity established. No public business/service address or ICO reference confirmed. Do not publish private account/residential details.

## Document coverage and release status

| Requested document | Consolidation / URL | Release status |
| --- | --- | --- |
| Privacy Policy | /privacy | Current factual notice; named operator/app first, TikTok and restricted-feature disclosures corrected |
| General Terms | /terms | Reviewed and expanded draft; commercial decisions/prices preserved |
| Customer Terms | /customer-terms | Draft; includes booking/appointment responsibilities and statutory remedies |
| Professional Terms | /professional-terms | Reviewed/expanded draft; existing plan catalogue and fees preserved |
| Cookie Policy | /cookies | Current storage/choice notice |
| Booking/Appointment | /customer-terms | Consolidated, no duplicate separate policy |
| Cancellation/Refund/No-show | /refunds | Reviewed draft; statutory rights/fairness clarified without changing live refund automation |
| Payments/Deposits/Payouts | /payments-policy | Draft; financial states and manual entries distinguished |
| Acceptable Use | /community-standards | Consolidated draft with professional/community standards |
| Community/Professional Standards | /community-standards | Consolidated draft |
| Complaints/Disputes | /complaints | Consolidated draft; existing support routes preserved |
| Closure/Data Deletion | /data-rights | Current process notice; staff-assisted, no fictitious self-service export/erasure |
| Retention | /privacy and /data-rights | Existing review schedule retained and clarified; sole-trader tax period corrected; no data deleted |
| DPA | /data-processing | Complete draft outline for final Article 28 schedules/approval; not falsely described as executed |
| Integrations/Sharing | /integrations-privacy | Current disclosure; public availability distinguished from technical implementation |
| Central index | /legal | Public, links all consolidated policies; explains notice/draft distinction |

Exact source copies of the five former policy pages are retained in archive-before-20261218 with baseline commit attribution. Financial quotes, booked-policy snapshots and plan/tax acknowledgements retain their existing records. No past acceptance is inferred from a policy view, login or publication.

## Implementation evidence

| Area | Actual implementation / limits | Action |
| --- | --- | --- |
| Registration | Supabase identity; /api/v1/accounts/enrol schema enforces professional 18+ and terms boolean; fallback RPC also checks these | Preserved; full general/professional legal version trail was missing |
| Acceptance evidence | Plan/tax and booking-specific snapshots exist; no general legal-acceptance table found | Prepared append-only forced-RLS legal_acceptances migration, gated same-origin private endpoint and authenticated review form; exact server version/account/time; no backfill. Gate defaults OFF. Migration not applied while final contract/backup rollout remains outstanding |
| Existing users | No evidence they accepted this new version | Do not manufacture agreement. Notify materially affected users and obtain fresh acceptance for new binding professional/processor obligations before activation; privacy corrections alone are information, not consent. Notification copy/activation plan below; no emails sent |
| Marketing | Category-specific set_my_marketing_preferences, separate controls, suppression/unsent-job cancellation | Preserved; CRM import explicitly does not opt clients into marketing |
| Optional analytics | engagementEnabled requires flag+secret; signed 180-day preference; 30-day random visitor and 30-minute session; rejection and withdrawal supported | Disclosed separately from profile-source consent and essential logs; no new tracker enabled |
| Health information | booking_preparation health_consent_at CHECK, customer explicit opt-in/withdraw, professional relationship permissions, cleanup after appointment | Dedicated process disclosed. General CRM warns against health/payment information. Free-text content cannot reliably be classified by a filter; do not claim it guarantees lawful processing |
| CRM/business | Client imports require lawful-basis confirmation; operational notes; isolated actor/professional checks; business suite gated | No new access, marketing consent or public activation |
| Rights/deletion | Public contact/support case workflows, identity review and operational deadlines; owner restrictions/deletion controls; no self-service global export/erase | Corrected disclosure; staff fulfilment and provider/backup follow-up remain operational obligations, not automatic guarantees |
| Retention | Review dates do not trigger automatic deletion of all records; specific preparation/location/journey/analytics cleanup differs | Public notices distinguish review from erasure and holds; no mass cleanup or customer data deletion |
| TikTok | Portal Not approved; reviewer names Privacy Policy only; same user.info.basic/video.list, callback, icon, description and demo retained | Correct opening and exact processing/withdrawal/retention disclosures; resubmit only after production URL verification |
| Instagram | Production flag false; basic-business media scope, draft/publish controls; deauth/deletion handlers | Keep disabled; do not describe as universally available or approval complete |
| Calendars | Google/Outlook/subscription production flags false; selected calendar, busy imports, generic mapped exports, encrypted tokens, disconnect clears active authority/busy times; some target mappings retained | Disclosed as restricted; external personal titles/attendees not shown to customers; no unrelated events modified |
| Infrastructure | Supabase, Vercel, Stripe, Resend, optional LiveKit/browser push; fonts/imagery/maps/postcode/email and chosen external links also receive requests | Added fuller recipient inventory; contracts/regions/transfer safeguards require tenant-specific verification |
| Public legal access | Proxy previously exempted only exact /privacy and /terms in maintenance | Exact allowlist expanded to legal notices only; private/nested paths and workspaces remain protected |
| Presentation | Existing AppIcon/Brand/PublicHeader reused, scoped legal CSS, collapsible linked contents, version/update date | No marketplace/dashboard redesign |

Production audit found business suite and Google/Microsoft/Apple-subscription/Instagram/TikTok flags false. No acceptance flag was created/enabled. Existing provider QA restrictions remain unchanged. No Stripe/payment operations, charges, fee updates, legal-agreement acceptance on behalf of customers or integration activation.

## Controller/processor assessment

GLOHAUS is controller for platform accounts, transactions, security, support and platform purposes. Professionals are independent controllers for their treatment/business purposes. GLOHAUS acts as processor only for private business records processed solely on documented professional instructions. Shared data alone does not establish joint control; any genuinely jointly determined activity needs a specific assessment and appropriate arrangement. Stripe/provider activities may have independent-controller purposes as well as instructed processing. Do not label every recipient a processor.

An Article 6 basis and separate Article 9 condition are needed for health data. Dedicated explicit consent does not prove valid consent to treatment. Complete a DPIA screening for health data, location, minors and profiling before relevant expansion; document necessity, minimisation, access, retention, incident response and residual risk. No solely automated significant-decision system was identified in the reviewed business analytics. Source labels and attendance indicators are not conclusive evidence for penalties.

## Owner information and specialist/operational requirements

1. **Mandatory public address:** identify and authorise an appropriate geographic business establishment/service address. No private residential address is published. Low-cost first option: existing genuine business premises with permission and effective document-service arrangements. An accountant/coworking arrangement may help only if appropriate to actual use and relevant legal tests. A mailing/registered-office product alone does not establish compliance with the geographic-establishment requirement; sole traders do not need a company-only registered-office subscription. No service purchased.
2. **ICO:** complete the official fee assessment using actual activities; marketplace/controller processing beyond narrow exemptions is likely fee-liable. Tier 1 currently £52/year or £47 Direct Debit if applicable; no registration/payment or exemption declaration made. ICO register publishes controller name/address, so address privacy must be resolved before registration. No company/ICO/VAT reference invented. Check actual HMRC registration/turnover obligations; sole traders do not need Companies House incorporation just to operate as sole traders.
3. **Legal review:** confirm consumer-service early-performance/cooling-off treatment, trader/platform contracting allocation, refund/fee fairness, product rights, ADR deadlock handling, subscription requirements and tax/marketplace reporting obligations. Do not blanket-exempt all dated beauty bookings or retain all fees regardless of statutory remedy. Existing automation is unchanged; support handles statutory claims that automated rules cannot determine. The source audit found discovery headline/service-preview prices and budget filters omitted the existing mandatory booking fee, while public profiles already included it. Corrected public discovery aggregates, matching-service prices, service-preview API and budget/under-£50 filters to include the configured fee. No stored service price, fee amount, quote, commission, checkout or payment setting changed. Existing early-service affirmative request and statutory cooling-off refund protection were found in booking-picker and booking-policy functions; live acceptance remains paused.
4. **Processor and transfer schedules:** approve DPA counterparties/instructions, processor contracts, actual tenant regions and subprocessors, UK transfer mechanism/assessments, personnel confidentiality, retention/return/deletion/audit/assistance arrangements. Do not claim every provider contract or international safeguard was independently verified from source code.
5. **Security operations:** evidence managed backups and isolated restore, regular privileged-access review, incident escalation and breach decision records. Existing release documentation requires a verified backup/restore before production database mutation; the new additive acceptance migration is prepared but not applied. A processor breach notice must be without undue delay; controller ICO report is within 72 hours where required, with high-risk subject notices as applicable. Do not describe untested operational procedures as completed.
6. **Children/online safety:** professional 18+ declaration does not age-assure all customers. Assess Children's Code/DPIA and Online Safety Act scope (messaging/UGC/live/discovery). Complete applicable illegal-content risk and children's access/risk assessments and mitigations; no Ofcom compliance claim or false adult-only certification. Specialist scope advice may be needed; marketplace reviews alone should not be assumed exempt when broader UGC/messaging exists.

## Controlled legal release

Publish the corrected factual privacy notice and public legal index; keep contractual revisions clearly marked drafts while mandatory information/final review is missing. This does not retrospectively replace a booked policy/plan. After operator details/legal schedules are approved: archive the approved version/content, verify backup/restore, apply and validate the acceptance migration, connect approved versions to enrolment/renewed-acceptance flows, notify affected users with reasonable notice, test acceptance/decline/access/withdrawal separately, then authorise the acceptance gate and relevant feature rollout. A standalone acceptance recorder is prepared; it is not falsely described as already enforcing all historic customer journeys. Do not enable new processing merely by toggling a configuration flag without these steps.

Suggested material-update notice (NOT SENT): “We have updated GLOHAUS's legal information to identify Haroon Ayeni trading as GLOHAUS, explain the platform's current data use and clarify professional/customer responsibilities. Privacy choices remain separate. Where new binding terms apply, we will show the approved version and effective date and ask for agreement before it takes effect. Existing statutory rights and already agreed transaction terms are preserved.”

Rollback: PR #279 production dpl_6kxuXZDQNT9UqbTNABynFSQvS6nt. No production migration/data mutation in this release; acceptance stays disabled. Do not roll back an accurate operator correction merely to restore an older omission.

## Authoritative research used

- https://www.legislation.gov.uk/uksi/2002/2013/regulation/6
- https://www.businesscompanion.info/en/quick-guides/miscellaneous/company-and-business-names
- https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee/exemptions
- https://ico.org.uk/for-organisations/data-protection-fee/faqs-data-protection-fee-payment-and-online-registration/
- https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/
- https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/contracts-and-liabilities-between-controllers-and-processors-multi/what-needs-to-be-included-in-the-contract/
- https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-pecr-rules/
- https://www.gov.uk/government/publications/cancelling-goods-or-services-guide-for-consumers/cancelling-goods-or-services
- https://www.gov.uk/government/publications/unfair-commercial-practices-cma207/unfair-commercial-practices
- https://www.gov.uk/self-employed-records/how-long-to-keep-your-records
- https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/childrens-access-assessment-duties-under-the-online-safety-act
- https://developers.tiktok.com/docs/en/display-api-get-started

These are research sources, not proof of GLOHAUS registration, executed provider contracts or final compliance. Changing legislation/commencement must be checked for final advice and launch.
