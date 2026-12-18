import { policyDate, legalIdentity } from "@/modules/legal/identity";
import Link from "@/components/branded-link";
import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Refunds & Cancellations" };

export default function RefundsPage() {
  return (
    <PolicyPage
      updated={policyDate}
      showAppIcon
      title="Refunds & Cancellations"
      summary="How GLOHAUS expects refunds, cancellations and professional non-fulfilment to be handled."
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
        <h2>Customer requests</h2>
        <p>
          Refund eligibility depends on the booking or product circumstances,
          the evidence available, the applicable cancellation terms and any
          rights that cannot lawfully be excluded. If the professional cancels
          your appointment, your service deposit will be refunded in full.
          GLOHAUS may issue full or partial refunds in other circumstances where
          appropriate.
        </p>
      </section>
      <section>
        <h2>Professional non-fulfilment</h2>
        <p>
          If a professional does not provide an agreed service or fails to
          fulfil a product order, an eligible customer refund should normally be
          funded from the professional side of the transaction before GLOHAUS
          revenue, subject to applicable law, payment-provider requirements and
          the final terms.
        </p>
      </section>
      <section>
        <h2>GLOHAUS fees</h2>
        <p>
          Professional commissions and other GLOHAUS platform revenue are
          generally intended to be non-refundable to the professional. The final
          launch terms must preserve any customer rights or payment-provider
          obligations that override this commercial rule.
        </p>
      </section>
      <section>
        <h2>Protection periods</h2>
        <p>
          Professional service proceeds remain protected before release, and
          product proceeds remain protected around confirmed delivery. Refunds,
          disputes, chargebacks or reviews may delay or restrict release and
          withdrawal.
        </p>
      </section>
      <section>
        <h2>Shortfalls</h2>
        <p>
          If a professional-caused refund exceeds funds currently held for that
          professional, GLOHAUS may record an outstanding professional
          obligation and offset future eligible earnings before further
          withdrawals.
        </p>
      </section>
      <section>
        <h2>Statutory cancellation and fair charges</h2>
        <p>
          A professional’s cancellation window or no-show policy cannot override
          statutory consumer rights. Deposit retention and cancellation charges
          must be fair and proportionate to legally recoverable loss, taking
          reasonable mitigation into account; refilling a slot is relevant. A
          no-show or attendance flag is evidence to review, not an automatic
          legal entitlement to charge. Request a breakdown or raise a dispute if
          you disagree.
        </p>
        <p>
          Do not assume that every dated beauty booking is excluded from the
          Consumer Contracts Regulations. Where distance-service cancellation
          rights apply, the responsible trader must give the required
          information and obtain any applicable express request for early
          performance and acknowledgment before relying on a loss of the
          cancellation right. A platform deadline is not a shorter statutory
          deadline. Statutory claims can be raised through{" "}
          <Link href="/complaints">support and complaints</Link> even where an
          automatic refund control is unavailable.
        </p>
      </section>
      <section>
        <h2>Service failure and payment completion</h2>
        <p>
          Where a service is not provided or lacks the required reasonable care
          and skill, applicable remedies remain available. Internal commission
          allocation does not reduce a customer’s statutory refund entitlement.
          A refund request, approval, provider submission and bank completion
          are separate stages. Customer-facing mandatory fees must be assessed
          as part of the lawful remedy, not labelled universally non-refundable.
          Card-provider rights and court remedies are preserved.
        </p>
      </section>
    </PolicyPage>
  );
}
