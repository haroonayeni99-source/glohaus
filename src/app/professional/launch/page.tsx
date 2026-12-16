import Link from "@/components/branded-link";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Launch your beauty business · GLOHAUS PRO",
  robots: { index: false, follow: false },
};
const steps = [
  {
    title: "Prepare a bookable service",
    text: "Choose the specific services and specialities you are trained to offer. Set accurate durations, preparation requirements, prices and realistic working hours. Keep your qualifications and insurance appropriate to your work.",
    links: [
      ["Services and specialities", "/professional/services"],
      ["Working hours", "/professional/availability"],
      ["Appointment policies", "/professional/policies"],
    ],
  },
  {
    title: "Publish work you can stand behind",
    text: "Use your own work and images you have permission to share. Describe your experience accurately, including when you are newly qualified. Publishing a page and completing identity verification are separate steps; your existing eligibility and booking limits still apply.",
    links: [
      ["Setup and verification status", "/professional/setup"],
      ["Your portfolio", "/professional/portfolio"],
      ["Preview your page", "/professional-preview"],
    ],
  },
  {
    title: "Bring clients who already know your work",
    text: "Find your personal booking link in the Business Hub and share it with people who asked for it. Let clients choose a service and book through GLOHAUS. Keep client details private and record permission before storing or contacting them. Importing a contact does not create a booking, a referral or marketing consent.",
    links: [
      ["Personal link and Business Hub", "/professional/performance"],
      ["Your booked clients", "/professional/clients"],
    ],
  },
  {
    title: "Prepare for your first appointment",
    text: "Review the booked service, agreed preparation and appointment policy with your client. Keep availability accurate, use the existing booking and payment flow, and mark an appointment complete only after the service takes place. Follow the existing cancellation, refund and dispute process when needed.",
    links: [
      ["Appointments", "/professional/bookings"],
      ["Messages", "/messages?view=professional"],
      ["Wallet and payment records", "/professional/wallet"],
    ],
  },
  {
    title: "Learn from completed visits",
    text: "Use the Business Hub to distinguish booked service value from actual captured payments and your wallet. Check returning clients and future bookings. Retention needs a full observation window; a new business may not have enough completed visits to measure it yet. Ask clients whether they want follow-up contact before sending promotional reminders.",
    links: [
      ["Business Hub", "/professional/performance"],
      ["Client directory", "/professional/clients"],
      ["Existing referral tools", "/professional/referrals"],
    ],
  },
] as const;
export default async function Page() {
  const access = await pageAccount("professional");
  if (!access.account) return <AccessMessage code={access.error} />;
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="more"
        displayName={access.account.displayName}
        professionalId={access.account.professionalId}
      />
      <main id="main" className="pro-main pro-management-page">
        <Link className="back-link" href="/professional/more">
          ← More
        </Link>

        <h1>Launch support</h1>
        <p className="lead">
          A practical path for newly qualified professionals and established
          businesses joining GLOHAUS. Work through the existing tools at your
          own pace.
        </p>
        <section className="pro-panel">
          <h2>Joining through a beauty academy?</h2>
          <p>
            Use your own professional account and complete the same setup and
            verification steps. An academy introduction does not approve
            qualifications, bypass eligibility checks, change your plan or
            activate a reward. Keep any course or cohort reference supplied by
            your academy for Owner support; do not upload classmates&apos;
            contact details.
          </p>
          <p>
            <Link href="/contact">
              Contact GLOHAUS about academy onboarding
            </Link>{" "}
            ·{" "}
            <Link href="/professional/plans">
              Review your existing plan and fees
            </Link>
          </p>
        </section>
        <section
          className="service-edit-list setup-steps"
          aria-label="Business launch steps"
        >
          {steps.map((step, index) => (
            <article className="service-edit-row setup-step" key={step.title}>
              <span className="setup-step-number" aria-hidden>
                {index + 1}
              </span>
              <div>
                <h2>{step.title}</h2>
                <p>{step.text}</p>
                <div className="editor-actions">
                  {step.links.map(([label, href]) => (
                    <Link key={href} className="button small" href={href}>
                      {label}
                    </Link>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </section>
        <p>
          This guidance does not enrol you into a paid subscription, change
          commission commitments, send messages or grant rewards.
        </p>
      </main>
    </div>
  );
}
