import { PolicyPage } from "@/components/policy-page";
import { policyDate } from "@/modules/legal/identity";
export const metadata = { title: "Data processing terms — draft" };
export default function Page() {
  return (
    <PolicyPage
      title="Data processing terms"
      summary="Draft processor terms for restricted professional business tools. Not yet incorporated into an active processing agreement."
      updated={policyDate}
      showAppIcon
    >
      <section>
        <h2>Status, parties and scope</h2>
        <p>
          These draft terms require final operator business-information,
          subprocessor/transfer and legal review before acceptance and
          activation. They are not evidence that a signed Article 28 agreement
          is already in force. The proposed processor is Haroon Ayeni, trading
          as GLOHAUS; the controller is the identified independent professional
          instructing the restricted client-management service. Separate
          marketplace/controller processing remains governed by the Privacy
          Policy.
        </p>
      </section>
      <section>
        <h2>Processing instructions and duration</h2>
        <p>
          Processing is limited to hosting, organising, retrieving, securing,
          exporting and supporting the professional’s authorised client/business
          records for the duration of the agreed service and necessary
          return/deletion handling. Documented instructions consist of the
          agreed service specification and lawful authenticated account actions;
          they do not authorise unrelated marketing, sale or public disclosure.
          GLOHAUS must inform the controller if an instruction appears to
          infringe data protection law and must not follow an unlawful
          instruction.
        </p>
      </section>
      <section>
        <h2>Data and people</h2>
        <p>
          People include the professional’s clients and relevant authorised
          staff/contacts. Data may include client identity/contact details,
          service and booking history, consent records, operational notes,
          consultation/patch-test completion, selected explicit-consent
          preparation information, waiting-list requests, attribution labels and
          professional financial records. Special-category health data is
          permitted only through the agreed restricted process with a documented
          Article 6 basis and Article 9 condition. General notes/imports must
          not become an unrestricted medical-record repository.
        </p>
      </section>
      <section>
        <h2>Controller responsibilities</h2>
        <p>
          The professional must provide fair privacy information, establish and
          document lawful instructions/bases and required choices, minimise the
          data, keep it accurate, control authorised users and protect exports.
          The professional must handle treatment decisions and its independent
          regulatory duties. GLOHAUS cannot manufacture the client’s consent
          from a professional’s attestation. Controller obligations do not
          remove the processor’s direct statutory duties.
        </p>
      </section>
      <section>
        <h2>Confidentiality and security</h2>
        <p>
          Authorised personnel must be bound by appropriate confidentiality
          obligations. GLOHAUS must apply risk-appropriate Article 32 measures,
          including authenticated access, professional isolation, protected
          privileged access, encrypted transport and protected credentials, and
          processes for resilience, recovery and security review. The completed
          security schedule must identify actual backup/restore, access-review
          and incident procedures; this draft does not certify that unverified
          procedures have been tested.
        </p>
      </section>
      <section>
        <h2>Subprocessors and international transfers</h2>
        <p>
          The final agreement must identify approved subprocessors, functions,
          relevant locations and transfer safeguards. Proposed infrastructure
          includes Supabase, Vercel and configured communication providers only
          to the extent they process these records on instructions. Separate
          independent provider-controller activities are not relabelled as
          subprocessors. Additional/replacement subprocessors require the agreed
          prior authorisation and notice/objection process. Equivalent Article
          28 obligations must flow down; GLOHAUS remains responsible for its
          subprocessors as required by law. Restricted transfers require the
          applicable UK adequacy route or appropriate safeguards and assessment,
          not an assumption of UK-only hosting.
        </p>
      </section>
      <section>
        <h2>Assistance and incidents</h2>
        <p>
          Taking account of the processing and information available, GLOHAUS
          must assist with data-subject rights, security, breach
          assessment/notifications, DPIAs and regulatory consultation. A
          processor must notify the controller without undue delay after
          becoming aware of a personal data breach, with available information
          and further updates; it must not wait for a promised investigation
          period before notifying. The controller decides its own
          ICO/data-subject notification duties and statutory deadlines, with
          necessary assistance.
        </p>
      </section>
      <section>
        <h2>Return, deletion and audit</h2>
        <p>
          At the end of the agreed service, the controller must be able to
          choose return or deletion of processor-held data and deletion of
          copies unless UK law requires retention. Documented backup
          isolation/expiry and legal-hold exceptions must be explained and
          unnecessary restored copies restricted. GLOHAUS must provide
          information necessary to demonstrate Article 28 compliance and
          allow/contribute to appropriate audits and inspections, subject to
          proportionate confidentiality/security arrangements that do not defeat
          the legal right. Any separately agreed fees must not obstruct required
          assistance or statutory rights.
        </p>
      </section>
      <section>
        <h2>Finalisation requirements</h2>
        <p>
          Before use, complete the operator address, controller identification,
          service/security schedule, subprocessor authorisation and notice
          process, provider contracts, transfer assessments, assistance
          arrangements and versioned acceptance record. No retrospective
          acceptance is created. The restricted business-tool release gates
          remain closed pending applicable acceptance and launch requirements.
        </p>
      </section>
    </PolicyPage>
  );
}
