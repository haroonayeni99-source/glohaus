import { policyDate, legalIdentity } from "@/modules/legal/identity";
import Link from "@/components/branded-link";
import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Marketplace Terms" };

export default function MarketplaceTermsPage() {
  return (
    <PolicyPage
      updated={policyDate}
      showAppIcon
      title="Marketplace Terms"
      summary="Additional rules for products sold by professionals through the GLOHAUS Shop."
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
        <h2>Product listings</h2>
        <p>
          Professionals are responsible for accurate product descriptions,
          prices, stock, fulfilment information and any product-specific legal
          or safety obligations that apply to them.
        </p>
      </section>
      <section>
        <h2>Commission</h2>
        <p>
          GLOHAUS currently applies a 10% professional-side commission to
          eligible product sales. This commission is visible to professionals
          and is not presented to customers as a professional commission charge.
        </p>
      </section>
      <section>
        <h2>Order protection</h2>
        <p>
          Customer payment is handled through the GLOHAUS marketplace payment
          flow. Professional proceeds remain protected until the relevant
          fulfilment and delivery conditions have been satisfied. Confirmed
          delivery is followed by the platform release period before eligible
          professional proceeds become withdrawable.
        </p>
      </section>
      <section>
        <h2>Failure to ship or fulfil</h2>
        <p>
          If a professional does not fulfil a paid order, the customer may be
          eligible for a refund. The professional side of the transaction should
          normally bear the refund impact before GLOHAUS commission, subject to
          applicable law, payment-provider requirements and the final launch
          terms.
        </p>
      </section>
      <section>
        <h2>Disputes</h2>
        <p>
          GLOHAUS may request evidence, hold funds, restrict withdrawals or
          review accounts where an order is disputed, reported as missing,
          cancelled, refunded or otherwise requires investigation.
        </p>
      </section>
      <section>
        <h2>Consumer information and returns</h2>
        <p>
          The identified seller must disclose its identity and contact/service
          address, accurate product information, the total including mandatory
          charges, delivery terms and applicable cancellation/return information
          before purchase. Applicable distance-sale cancellation rights and
          faulty/misdescribed-goods remedies are not excluded by platform
          release periods. Any hygiene-seal or personalised-goods exception
          applies only where its legal conditions are met and properly
          disclosed; it is not a blanket exception for beauty products. Product
          safety, recall and evidence duties remain with the responsible
          parties. Contact <Link href="/complaints">support</Link> if the
          ordinary order controls do not resolve a statutory claim.
        </p>
      </section>
    </PolicyPage>
  );
}
