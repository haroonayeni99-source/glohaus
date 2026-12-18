import { policyDate, legalIdentity } from "@/modules/legal/identity";
import Link from "@/components/branded-link";
import { PolicyPage } from "@/components/policy-page";

export const metadata = { title: "Terms of Use" };

export default function TermsPage() {
  return (
    <PolicyPage
      showAppIcon
      title="Terms of Use"
      updated={policyDate}
      summary="The general rules for using GLOHAUS as a customer, visitor or account holder."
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
        <h2>Using GLOHAUS</h2>
        <p>
          GLOHAUS is a marketplace that helps customers discover independent
          beauty professionals, book services, buy eligible products,
          communicate and manage supported payments. Users must provide accurate
          account information and use the platform lawfully.
        </p>
      </section>
      <section>
        <h2>Bookings and prices</h2>
        <p>
          Customer-facing booking prices show the professional service price
          plus the mandatory £1 GLOHAUS booking fee before checkout.
          Professional commissions, subscription charges and payout amounts are
          commercial terms between GLOHAUS and the professional and are not
          customer-facing charges.
        </p>
      </section>
      <section>
        <h2>Payments</h2>
        <p>
          Supported payments are processed through GLOHAUS payment providers. A
          booking may include a professional-required deposit, capped by the
          platform rules, plus the separate GLOHAUS booking fee. Product
          purchases and professional payouts follow their own marketplace
          payment flows.
        </p>
      </section>
      <section>
        <h2>Behaviour and misuse</h2>
        <p>
          Users must not misuse accounts, payment systems, messaging, reviews,
          location-sharing features, promotions or other platform tools. GLOHAUS
          may restrict features or accounts where necessary to protect users,
          professionals, payments or platform integrity.
        </p>
      </section>
      <section>
        <h2>Independent professionals</h2>
        <p>
          Beauty professionals are responsible for the services and products
          they provide, their qualifications where required, their business
          information and their own tax obligations. GLOHAUS provides
          marketplace and payment infrastructure but does not promise that every
          service or product will suit every customer.
        </p>
      </section>
      <section>
        <h2>Optional travel estimates</h2>
        <p>
          Travel estimates and departure reminders support appointment planning
          and are not guarantees of arrival, traffic conditions, transport
          operation, accessibility or attendance. Check current directions
          before travelling. Optional Google Maps services are subject to the{" "}
          <a
            href="https://maps.google.com/help/terms_maps/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google Maps Terms of Service
          </a>{" "}
          and{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google Privacy Policy
          </a>
          . GPS, route estimates and reminders do not automatically create a
          lateness penalty or cancel an appointment.
        </p>
      </section>
      <section>
        <h2>Your rights and related terms</h2>
        <p>
          The independent professional supplies the treatment; the identified
          Shop seller supplies products. GLOHAUS remains responsible for its own
          platform services and legal obligations. See{" "}
          <Link href="/customer-terms">customer and booking terms</Link>,{" "}
          <Link href="/refunds">refunds and cancellations</Link>,{" "}
          <Link href="/payments-policy">payments and payouts</Link>,{" "}
          <Link href="/community-standards">
            acceptable use and professional standards
          </Link>{" "}
          and <Link href="/complaints">complaints</Link>. Nothing excludes
          statutory consumer rights, fraud liability, or death/personal injury
          liability caused by negligence. Services must meet applicable
          reasonable care and skill requirements. A platform policy is not
          permission to retain an unfair cancellation charge.
        </p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>
          Changes must be brought to users’ attention appropriately. Material
          contractual changes require the applicable notice and, where required,
          fresh agreement before they take effect; previously accepted
          transactions are not retrospectively rewritten by publishing a draft.
          Privacy notices are information, not blanket consent. Optional
          marketing, tracking, health-data and provider choices remain separate.
        </p>
      </section>
    </PolicyPage>
  );
}
