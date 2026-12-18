import { policyDate, legalIdentity } from "@/modules/legal/identity";
import Link from "@/components/branded-link";
import { professionalPlanCatalogue } from "@/modules/professionals/plans";
import { money } from "@/modules/professionals/domain";
import { planPercent } from "@/modules/professionals/plan-pricing";
import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Professional Terms" };

export const dynamic = "force-dynamic";

export default async function ProfessionalTermsPage() {
  const plans = await professionalPlanCatalogue();
  return (
    <PolicyPage
      updated={policyDate}
      showAppIcon
      title="Professional Terms"
      summary="The commercial terms professionals should review before providing services or selling products through GLOHAUS."
    >
      <section>
        <h2>Operator and related policies</h2>
        <p>
          GLOHAUS is operated by {legalIdentity.operator}, trading as GLOHAUS, a{" "}
          {legalIdentity.structure}. Contact{" "}
          <a href={`mailto:${legalIdentity.email}`}>{legalIdentity.email}</a>.
          “We”, “us” and “our” refer to that operator. Our{" "}
          <Link href="/legal">Legal &amp; Privacy Centre</Link> explains which
          notices are current and which contractual updates await final review.
        </p>
      </section>
      <section>
        <h2>Eligibility</h2>
        <p>
          Professional/service-provider accounts are intended for users aged 18
          or over. Professionals must provide accurate business and payout
          information and complete required payment-provider onboarding before
          receiving payouts.
        </p>
      </section>
      <section>
        <h2>Service plans and commission</h2>
        <p>
          {plans
            .map(
              (plan) =>
                `${plan.name} is ${money(plan.monthlyPricePence)}/month with ${planPercent(plan.serviceCommissionBasisPoints)} GLOHAUS service commission.`,
            )
            .join(" ")}{" "}
          The applicable monthly price and rate are shown before a professional
          accepts or changes a plan.
        </p>
      </section>
      <section>
        <h2>Products and withdrawals</h2>
        <p>
          Product sales carry a 10% GLOHAUS commission. Standard withdrawal has
          no GLOHAUS withdrawal fee. Instant withdrawal carries a 4% GLOHAUS fee
          and is only available where the connected payout account is eligible.
        </p>
      </section>
      <section>
        <h2>Earnings visibility</h2>
        <p>
          Professionals can see their commission, subscription, withdrawal fees
          and professional earnings breakdown inside professional-only areas.
          Customers are not shown the professional commission percentage or the
          professional payout amount.
        </p>
      </section>
      <section>
        <h2>Fulfilment and refunds</h2>
        <p>
          Professionals are responsible for fulfilling accepted services and
          product orders. Professional-caused failures may reduce pending or
          available earnings, create outstanding obligations or delay
          withdrawals. GLOHAUS commission is generally intended to remain
          non-refundable to the professional, subject to applicable law and
          final legal terms.
        </p>
      </section>
      <section>
        <h2>Tax</h2>
        <p>
          Professionals remain responsible for determining, reporting and paying
          their own applicable taxes, VAT, National Insurance and other business
          obligations. GLOHAUS transaction summaries are records, not tax advice
          or a tax return.
        </p>
      </section>
      <section>
        <h2>Client information and restricted business tools</h2>
        <p>
          Where enabled, CRM imports/exports, private notes, consultation and
          patch-test records, trusted-client controls, waiting lists, booking
          links, reminders, finance and analytics must be used only with
          authority, an appropriate lawful basis and required client choices.
          Ordinary notes/import files must not contain sensitive health
          information or payment credentials. Use the dedicated explicit-consent
          health preparation process where available. Do not treat a booking,
          import or terms acceptance as marketing consent.
        </p>
        <p>
          Professionals are controllers for their own treatment and
          client-business purposes. Where GLOHAUS processes private business
          records only on documented instructions, processor terms are required.
          The <Link href="/data-processing">draft data processing terms</Link>{" "}
          and subprocessor/transfer arrangements require final review before
          activation of that processing. No unsupported guarantee of UK-only
          storage or complete regulatory compliance is made.
        </p>
      </section>
      <section>
        <h2>Business policies, reports and complaints</h2>
        <p>
          Professional cancellation and deposit policies must be disclosed, fair
          and consistent with statutory rights. Trusted-client exemptions remain
          subject to existing server checks and do not waive unrelated fees.
          Waiting-list reservations expire and are not completed bookings.
          Professional-recorded off-platform receipts are not Stripe-verified
          transactions. Reports distinguish booked, pending, captured, recorded,
          settled and estimated values; professionals remain responsible for
          reconciliation and tax obligations. See{" "}
          <Link href="/payments-policy">payment records</Link>,{" "}
          <Link href="/community-standards">professional standards</Link> and{" "}
          <Link href="/complaints">complaints and review</Link>.
        </p>
      </section>
    </PolicyPage>
  );
}
