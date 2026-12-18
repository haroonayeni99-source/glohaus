import Link from "@/components/branded-link";
import { PolicyPage } from "@/components/policy-page";
import { legalDocuments } from "@/modules/legal/documents";
import { legalIdentity, policyDate } from "@/modules/legal/identity";
export const metadata = { title: "Legal & Privacy Centre" };
export default function Page() {
  return (
    <PolicyPage
      title="Legal & Privacy Centre"
      summary="Policies for customers, independent professionals and visitors."
      updated={policyDate}
      publication="notice"
      showAppIcon
    >
      <section>
        <h2>GLOHAUS legal operator</h2>
        <p>
          {legalIdentity.operator}, trading as GLOHAUS, operates this
          application and website as a {legalIdentity.structure}. Contact{" "}
          <a href={`mailto:${legalIdentity.email}`}>{legalIdentity.email}</a>.
        </p>
        <p>
          Privacy notices describe current processing and restricted-feature
          conditions. Contractual draft updates remain subject to final
          business-information and legal review; they do not replace previously
          accepted commercial terms. Statutory rights continue to apply.
          Restricted integrations and business tools are not activated by
          publishing these documents.
        </p>
      </section>
      <section className="legal-index">
        <h2>Privacy and data choices</h2>
        <Link href="/privacy">Privacy Policy</Link>
        {["cookies", "data-rights", "integrations-privacy"].map((key) => (
          <Link key={key} href={`/${key}`}>
            {legalDocuments[key as keyof typeof legalDocuments].title}
          </Link>
        ))}
      </section>
      <section className="legal-index">
        <h2>Terms and marketplace policies</h2>
        <Link href="/terms">General Terms of Use</Link>
        <Link href="/customer-terms">Customer and booking terms</Link>
        <Link href="/professional-terms">Professional Terms</Link>
        <Link href="/marketplace-terms">Shop Marketplace Terms</Link>
        <Link href="/refunds">Cancellations, refunds and no-shows</Link>
        <Link href="/payments-policy">Payments, deposits and payouts</Link>
        <Link href="/community-standards">
          Acceptable use and professional standards
        </Link>
        <Link href="/complaints">Complaints and dispute resolution</Link>
        <Link href="/data-processing">
          Data processing terms — draft for final review
        </Link>
      </section>
      <section>
        <h2>Contact and changes</h2>
        <p>
          <Link href="/contact">Contact Us</Link> for questions, a privacy
          request, complaint or accessible copy. Notices carry a version and
          update date. Optional consent is separate from terms acceptance; a new
          notice does not automatically grant consent or rewrite a past
          transaction.
        </p>
      </section>
    </PolicyPage>
  );
}
