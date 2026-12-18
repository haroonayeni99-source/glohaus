import { legalIdentity, policyDate } from "@/modules/legal/identity";
import { PolicyPage } from "@/components/policy-page";
import { retentionSchedule } from "@/modules/support/operations";
import Link from "@/components/branded-link";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <PolicyPage
      showAppIcon
      publication="notice"
      title="Privacy Policy"
      updated={policyDate}
      summary="How GLOHAUS handles personal information across its website, marketplace and professional tools."
    >
      <section id="operator">
        <h2>GLOHAUS and its legal operator</h2>
        <p>
          GLOHAUS is the name of our application and platform, including the
          website at www.glohaus.shop, its marketplace and professional business
          tools. GLOHAUS is operated by {legalIdentity.operator}, trading as
          GLOHAUS, a {legalIdentity.structure}. In this Privacy Policy,
          “GLOHAUS”, “we”, “us” and “our” mean {legalIdentity.operator}, trading
          as GLOHAUS.
        </p>
        <p>
          For privacy questions or requests, email{" "}
          <a href={`mailto:${legalIdentity.email}`}>{legalIdentity.email}</a> or
          use our{" "}
          <Link href="/contact?topic=Privacy%20%26%20data%20request">
            privacy request form
          </Link>
          . You do not need an account to contact us.
        </p>
      </section>
      <section id="roles">
        <h2>Our role and professionals’ responsibilities</h2>
        <p>
          We are a data controller for GLOHAUS accounts, marketplace operation,
          bookings, transaction records, platform messages, fraud prevention,
          safety, support and our own analytics. Independent professionals are
          controllers for the treatment and business records they decide to
          collect and use, including their own client lists and treatment
          decisions. Where we store their private business records solely on
          their documented instructions, we act as a processor. A professional’s
          own privacy notice also applies to their independent processing.
        </p>
        <p>
          Sharing booking information does not automatically make the parties
          joint controllers. Where an activity involves joint decisions about
          purposes and means, the parties must assess and document their roles
          and responsibilities. We do not use private consultation information
          for advertising or customer-acquisition analytics.
        </p>
      </section>
      <section id="young-people">
        <h2>Young people and treatment eligibility</h2>
        <p>
          Professional accounts require an 18+ declaration. Customer treatment
          eligibility depends on the service, applicable law and the
          professional’s suitability and safeguarding duties; professional
          registration controls do not establish every customer’s age. Do not
          send unnecessary information about a child. If information about a
          child has been supplied inappropriately, contact us so we can assess
          and address it. We do not treat a general terms checkbox as valid
          parental consent or permission for sensitive processing.
        </p>
      </section>
      <section id="lawful-bases">
        <h2>Purposes and lawful bases</h2>
        <p>
          We use information necessary to provide requested accounts, bookings,
          purchases and communications to perform our contract with you or take
          requested pre-contract steps. We rely on legal obligations for
          applicable accounting, tax and regulatory records. We rely on
          legitimate interests, assessed against your rights, for proportionate
          security, fraud prevention, dispute handling and service reliability.
          Optional marketing, non-essential tracking and optional location
          sharing use the separate choices described here. Consent is not
          bundled into accepting our terms.
        </p>
        <p>
          Health information needs both an Article 6 lawful basis and an Article
          9 condition. The optional booking-preparation health field uses a
          separate explicit consent choice and a withdrawal control. A
          professional must establish a lawful basis and special-category
          condition for any separate treatment records they maintain; a contract
          or ordinary marketing consent alone is insufficient.
        </p>
      </section>
      <section id="health-and-business-records">
        <h2>Client records and sensitive information</h2>
        <p>
          Restricted professional business tools include client
          creation/import/export, service histories, consultation and patch-test
          completion records, private operational notes, trusted-client deposit
          settings, attendance, waiting lists, consented rebooking reminders,
          financial records and aggregate analytics. These tools are not all
          publicly available: release-gated features remain unavailable until
          approved and activated. A professional must have authority and a
          lawful basis before importing client details or contacting a client.
        </p>
        <p>
          Do not put allergies, medical histories, payment credentials or
          sensitive health details in general CRM notes, imported spreadsheets,
          support screenshots, messages or analytics explanations. Use the
          dedicated optional consent-based booking-preparation health field
          where available, and supply only information necessary for the
          appointment. Its content is restricted to the relevant booking
          participants and authorised handling, and is cleared by the existing
          preparation cleanup after the appointment retention period. Completion
          checkboxes do not prove a medical assessment or valid consent to
          treatment.
        </p>
        <p>
          Client exports are private business records: professionals must
          protect downloaded copies and handle access, correction, withdrawal
          and deletion requests for their own records. Manual payment entries
          are professional-recorded information, not Stripe verification.
          Trusted-client exemptions and attendance records do not establish
          medical suitability or automatically justify a penalty.
        </p>
      </section>
      <section>
        <h2>Optional website engagement analytics</h2>
        <p>
          When this feature is enabled, we ask for your permission before
          recording page categories, active engagement time, scroll depth,
          selected interactions and Discover video viewing. Optional analytics
          is separate from account access, theme preferences, marketing and the
          existing per-profile referral consent. Rejecting it does not prevent
          browsing, booking or shopping.
        </p>
        <p>
          With permission, random browser identifiers help estimate unique
          visitors for up to 30 days and group activity into sessions. They do
          not identify a person across devices. Sessions expire after 30 minutes
          without interaction. Activity may be associated with a server-verified
          booking or purchase to measure conversion; the Owner sees aggregate
          reports rather than customer identities or individual browsing
          histories. Activity is retained for up to 90 days, with low-volume
          journey patterns suppressed.
        </p>
        <p>
          We do not send form values, search text, private messages, account
          identifiers, raw page URLs, query strings, payment credentials, IP
          addresses or full browser fingerprints to this analytics dataset. Our
          hosting and database providers process the data on our behalf.
          Essential hosting/security logs are separate. No activity is sent to
          advertising platforms, and no session recordings are created.
        </p>
        <p>
          Use “Analytics preferences” in the website footer to allow or reject
          analytics at any time. Withdrawing permission stops further collection
          and removes analytics identifiers from this browser; existing activity
          expires under the retention limit. Contact us about your privacy
          rights using the contact information in this policy. If tracking is
          disabled, no optional engagement events are collected.
        </p>
      </section>
      <section>
        <h2>Information GLOHAUS uses</h2>
        <p>
          This may include account details, profile information, booking and
          order records, payment references, messages, reviews, professional
          business information, support or refund evidence, device/security
          information and other information users choose to provide.
        </p>
      </section>
      <section>
        <h2>Payments</h2>
        <p>
          Card and payout details are handled by payment providers such as
          Stripe rather than being stored as raw card or bank credentials by
          GLOHAUS. GLOHAUS may retain payment references, transaction status,
          fees, refunds and payout records needed to operate the marketplace.
        </p>
      </section>
      <section>
        <h2>Location sharing and arrival</h2>
        <p>
          Booking-related journey location sharing is optional and
          consent-based. When a customer chooses to share while travelling to a
          confirmed appointment, the linked professional can see the latest
          shared location, its approximate accuracy and update time. Only the
          latest position is stored; GLOHAUS does not create a movement history.
          Positions older than 90 seconds are hidden from the professional and
          cleared by scheduled cleanup. Stopping sharing, cancellation,
          rescheduling or expiry revokes access and clears the position.
        </p>
        <p>
          Where Smart Arrival is enabled, customers separately choose whether to
          allow location-based proximity detection after acknowledging the
          current appointment instructions. Detection records an arrival event
          and accuracy, without storing the detection coordinates. Sharing a
          live position and enabling Smart Arrival are separate choices.
          Permission can be withdrawn, and manual check-in remains available.
          Location detection does not prove attendance or automatically create a
          charge, penalty or cancellation. Tracking pauses when the booking page
          is hidden; a closed or suspended browser may prevent detection.
        </p>
      </section>
      <section>
        <h2>Connected calendars and social portfolios</h2>
        <p>
          Google Calendar, Microsoft Outlook, Instagram, TikTok and
          Apple/private calendar subscriptions are currently restricted and not
          publicly enabled. External approval and acceptance requirements must
          be completed before public activation. The following explains
          processing when a connection is made available and a professional
          chooses it; it does not mean these integrations are currently open to
          all users. Professionals can then choose to connect their own Google
          or Microsoft calendar. GLOHAUS uses event identifiers, times and
          availability status to block busy slots. It does not request calendar
          event titles, descriptions or attendees for availability imports. If
          booking export is selected, GLOHAUS creates private appointments
          containing times and the title “GLOHAUS appointment”, then updates or
          cancels those events when the booking changes here. Calendar changes
          do not edit GLOHAUS bookings.
        </p>
        <p>
          Connection credentials are encrypted on the server. Disconnecting
          removes stored connection credentials and imported busy times; events
          already exported to your calendar may remain there. GLOHAUS uses
          connected calendar data for availability and the booking export you
          select, rather than advertising or public display.
        </p>
        <p>
          When enabled, connecting an eligible Instagram professional account or
          TikTok account lets GLOHAUS retrieve eligible media identifiers,
          links, captions, dates and previews for your portfolio. New imports
          default to private drafts. Publication follows your chosen controls;
          separately enabled automatic publication requires the professional’s
          opt-in. Published work identifies its source. Disconnecting hides
          linked imported work. Instagram also provides deauthorisation and
          data-deletion notifications to GLOHAUS.
        </p>
        <p>
          Where booking subscriptions are enabled, a private calendar link
          shares appointment times and cancellation status with the calendar
          application you choose. It contains no customer names, contact
          details, treatment names or notes. Anyone with the link can read those
          times. You can replace or revoke it in Calendar connections;
          previously downloaded calendar data may remain on your device.
          Subscriptions update one way from GLOHAUS, at the refresh interval
          chosen by your calendar application.
        </p>
      </section>
      <section id="tiktok">
        <h2>TikTok connection and portfolio data</h2>
        <p>
          Our optional TikTok integration is awaiting production approval and
          remains disabled for general public access. It uses TikTok Login Kit
          and Display API permissions <code>user.info.basic</code> and{" "}
          <code>video.list</code>. With your authorisation, TikTok returns
          authorisation information, which may include its account identifier,
          and access/refresh credentials. GLOHAUS uses the credentials to
          associate the connection with your professional account. The
          basic-profile permission does not mean every available profile field
          is collected. For portfolio imports, GLOHAUS reads eligible
          public-video IDs, descriptions/captions, creation dates, share links
          and cover previews for portfolio imports. Access and refresh tokens
          are stored encrypted on the server to support the authorised
          connection.
        </p>
        <p>
          GLOHAUS does not request private TikTok messages, contacts or private
          videos, and does not post, edit or delete videos on TikTok. Imported
          work follows your portfolio publication controls; only published items
          are customer-facing. Basic account information is not used to sign
          customers into GLOHAUS or target advertising. Disconnect in
          professional Calendar &amp; social connections to remove stored
          authorisation credentials, stop future synchronisation and hide linked
          imported items. GLOHAUS attempts provider revocation; if it cannot
          complete, you can also remove GLOHAUS in TikTok’s authorised-app
          settings.
        </p>
        <p>
          Disconnecting is not a request to delete your TikTok account. Hidden
          import metadata and necessary account/security evidence may remain
          until reviewed for deletion under this policy; hiding is not
          represented as erasure. To request deletion of GLOHAUS-held TikTok
          data, use{" "}
          <Link href="/contact?topic=Privacy%20%26%20data%20request">
            the privacy request form
          </Link>{" "}
          or email {legalIdentity.email}. We verify identity, erase eligible
          data and explain any lawful retention. TikTok independently processes
          its own account and platform data under{" "}
          <a href="https://www.tiktok.com/legal/page/eea/privacy-policy/en">
            TikTok’s Privacy Policy
          </a>
          .
        </p>
      </section>
      <section id="providers-transfers">
        <h2>Recipients, providers and international transfers</h2>
        <p>
          Relevant booking parties receive information needed for their
          appointments and communications. Public profile, published portfolio
          and review information is visible publicly. Authorised support and
          administrative staff access records only for their responsibilities.
          We may disclose proportionate information to payment providers,
          advisers, authorities or parties involved in a genuine legal claim
          where necessary and lawful. We do not sell personal information.
        </p>
        <p>
          Our technical providers include Supabase for authentication, database
          and relevant storage, Vercel for hosting and delivery, Stripe for
          payment and payout processing, Resend for configured email delivery,
          and LiveKit where enabled for live communication.
          Browser/operating-system push services deliver opted-in device
          notifications. Connected social, calendar and Google Maps providers
          receive data only for selected available features. Providers may act
          as processors for our instructions and independent controllers for
          their own regulated, security or account purposes. See{" "}
          <Link href="/integrations-privacy">
            integrations and data sharing
          </Link>{" "}
          for details and availability distinctions.
        </p>
        <p>
          Some presentation services receive ordinary request information,
          including IP address, when their resources load: Google Fonts supplies
          the approved typefaces, Unsplash supplies selected imagery, and
          OpenStreetMap or configured CARTO resources supply requested maps.
          Postcodes.io supports postcode/location lookups. Gmail processes
          correspondence sent to our business email. Choosing external WhatsApp,
          courier tracking or social links shares a request with that
          destination. These services are separate from our optional engagement
          analytics dataset; see the provider disclosures for their purposes and
          safeguards.
        </p>
        <p>
          Provider operations or support may involve countries outside the UK.
          Where a restricted transfer applies, the responsible party must use a
          valid UK adequacy route or appropriate safeguards, such as the UK IDTA
          or UK Addendum to approved standard contractual clauses, with the
          required risk assessment. We do not promise that all data stays in the
          UK or that every provider is UK-based. Contact us for information
          about the safeguards relevant to your data and how to obtain an
          appropriate copy.
        </p>
      </section>
      <section>
        <h2>Customer journey planning</h2>
        <p>
          Where the planner is enabled, GLOHAUS saves the selected transport
          mode, chosen journey allowance, buffer and departure time to support
          optional reminders. Manual directions keep your starting point in the
          browser until you open Google Maps. Where automatic estimates are
          configured, choosing to calculate sends your selected origin and the
          confirmed appointment destination to Google Maps through GLOHAUS.
          Driving estimates may include traffic forecasts; public-transport
          estimates use available timetables and do not guarantee live
          disruption coverage.
        </p>
        <p>
          Automatic rechecks are a separate optional choice that requires
          departure reminders. If selected, the chosen starting point is stored
          encrypted for that appointment and used for scheduled route
          calculations in the three hours before departure. It is removed at
          departure, on stopping rechecks, cancellation, rescheduling, location
          changes or disabling the feature. It is never shown to your
          professional or the Owner/Admin arrival console. Rechecks use the
          saved origin and do not track your movement or whether you have left.
          Google’s{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Privacy Policy
          </a>{" "}
          applies to information sent to Google Maps.
        </p>
      </section>
      <section>
        <h2>Appointment communications and records</h2>
        <p>
          The linked professional and customer can review their appointment
          instructions and arrival events. Authorised Owner/Admin staff can
          review instruction versions, recipients, delivery outcomes,
          browser-reported display events and explicit acknowledgements, and
          handle disputes or append corrections. An email being sent or
          delivered does not mean it was read. Push provider acceptance, a
          device-reported display and a notification click are recorded
          separately; none proves understanding. The Owner/Admin arrival console
          does not show a customer’s live coordinates, starting address or
          private journey plan.
        </p>
        <p>
          Saved journey plans and route-job metadata are removed by scheduled
          cleanup one day after the appointment ends; encrypted origins are
          cleared earlier as described above. Daily routing request/failure
          totals contain no origins and are kept for up to 100 days for usage
          monitoring. Private appointment pins and entrance instructions are
          redacted after 30 days. Arrival event details are retained for up to
          180 days, with a hold while an arrival dispute remains unresolved.
          Booking, payment and accepted-policy records follow their separate
          retention requirements.
        </p>
      </section>
      <section>
        <h2>Why information is used</h2>
        <p>
          Information may be used to provide accounts and bookings, process
          supported payments, operate the Shop, communicate between users,
          prevent abuse, resolve disputes, provide customer support, maintain
          records and improve platform reliability.
        </p>
      </section>
      <section>
        <h2>Customer acquisition and support</h2>
        <p>
          You can optionally confirm how you first found a professional.
          Recorded invitations, QR links, existing referral records and
          consented profile history may support that answer. A link alone does
          not establish a source or ownership of a customer. Unknown and
          conflicting information stays labelled for review. Source reporting
          does not change fees. Professionals receive their aggregate
          acquisition results; authorised Owner staff can review disputed
          records and retain decision history. Do not put sensitive information
          in source explanations.
        </p>
        <p>
          Support tickets and screenshots are private to authorised staff and
          anyone holding the private ticket link. Keep that link safe.
          Screenshots are re-encoded to remove embedded metadata; do not include
          passwords, card information or identity documents. Operational support
          alerts go to glohausuk@gmail.com. Inbound Gmail messages are not
          synchronised with the dashboard. Support history and source decisions
          are retained as needed for open cases, dispute handling,
          accountability and applicable record-keeping obligations. Contact us
          to request access, correction, restriction, objection or eligible
          deletion; we verify identity and explain any retention that remains
          necessary.
        </p>
      </section>
      <section>
        <h2>Notification choices</h2>
        <p>
          Optional marketing follows your recorded consent and opt-out settings.
          Essential account, booking, support and security communications are
          handled separately. You can manage available channel preferences in
          your account.
        </p>
      </section>
      <section>
        <h2>Retention and rights</h2>
        <p>
          For access, correction, deletion, restriction, objection or other
          privacy requests, use <a href="/contact">Contact Us</a> or email{" "}
          <a href="mailto:glohausuk@gmail.com">glohausuk@gmail.com</a>. We may
          need proportionate identity verification. Eligible requests are
          assessed against the applicable requirements; legal, financial and
          unresolved-dispute records may need to be retained.
        </p>
      </section>
      <section>
        <h2>How privacy requests and complaints are handled</h2>
        <p>
          <Link href="/contact?topic=Privacy%20%26%20data%20request">
            Make a privacy or data-rights request
          </Link>{" "}
          without creating an account. Tell us what information or action you
          need and how to identify the relevant account or booking. We use
          proportionate checks and do not routinely ask for identity documents
          where existing account checks are sufficient. A private ticket link
          alone does not prove identity.
        </p>
        <p>
          We normally respond to rights requests without undue delay and within
          one calendar month. Where necessary identity information, a justified
          clarification or a permitted extension affects the deadline, we
          explain what is needed and why. Extensions for complex or numerous
          requests are explained within the applicable initial period. Our
          two-weekday support target is an initial-response target, not a
          replacement for these rights.
        </p>
        <p>
          <Link href="/contact?topic=Privacy%20complaint">
            Raise a privacy complaint
          </Link>{" "}
          if you are concerned about our handling of your information. We
          acknowledge complaints within 30 days, investigate without undue
          delay, keep you informed and provide a reasoned outcome. You can ask
          for Owner review through the ticket appeal route. You can also{" "}
          <a
            href="https://ico.org.uk/make-a-complaint/"
            target="_blank"
            rel="noopener noreferrer"
          >
            complain to the Information Commissioner’s Office
          </a>
          .
        </p>
        <p>
          We record the request, review and outcome; protect information about
          other people; and explain any lawful restriction or continued
          retention. Requests are normally free. Eligible deletion does not
          automatically remove records we must retain for an unresolved dispute,
          accounting or legal obligation.
        </p>
      </section>
      <section id="security-and-rights">
        <h2>Security, choices and further information</h2>
        <p>
          We use authenticated account permissions, professional record
          isolation, protected administrative access and encrypted connection
          credentials. No system is risk-free. Report suspected unauthorised
          access promptly through Contact Us and do not send passwords or raw
          payment details. Breaches are assessed for applicable notification
          duties; we notify the ICO where required within the legal deadline,
          and affected people where required.
        </p>
        <p>
          Depending on the circumstances, you can request access, correction,
          erasure, restriction or portability, object to legitimate-interest
          processing and withdraw consent without affecting prior lawful use.
          You may complain to the ICO. We do not use these business analytics to
          make solely automated decisions with legal or similarly significant
          effects about individuals. Optional provider connections and browser
          permissions are separate from marketing consent.
        </p>
        <p>
          See our <Link href="/cookies">Cookie Policy</Link>,{" "}
          <Link href="/data-rights">
            account closure, data rights and retention information
          </Link>
          , and <Link href="/legal">Legal &amp; Privacy Centre</Link>. Material
          privacy changes will be highlighted on the relevant page or through an
          appropriate account notice. New purposes needing consent require a new
          choice; publishing a notice does not manufacture consent.
        </p>
      </section>
      <section>
        <h2>Retention schedule</h2>
        <p>
          We review operational retention monthly and the schedule annually.
          These are review periods: information is erased or anonymised when no
          longer needed, with earlier review on a valid request. A justified
          hold needs a recorded purpose and recheck date. A review entry does
          not itself delete records; authorised staff must complete and record
          the appropriate disposal, including relevant provider and backup
          follow-up.
        </p>
        <dl>
          {retentionSchedule.map(([record, period]) => (
            <div key={record}>
              <dt>
                <strong>{record}</strong>
              </dt>
              <dd>{period}</dd>
            </div>
          ))}
        </dl>
        <p>
          The shorter location and journey periods described above continue to
          apply. We retain only the minimum evidence needed for a justified
          exception; a general possibility that information might be useful is
          not a reason to keep it indefinitely.
        </p>
      </section>
    </PolicyPage>
  );
}
