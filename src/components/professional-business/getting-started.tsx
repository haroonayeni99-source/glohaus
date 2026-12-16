import Link from "@/components/branded-link";

const steps = [
  {
    title: "Review your booking protection",
    text: "Check your existing cancellation rules, deposits and reminders. Record attendance from the appointment. Eligible returning clients can receive a discretionary deposit exemption through trusted-client controls; mandatory platform payment and full-prepayment requirements remain. Exceptional circumstances and disputes keep the existing review process.",
    href: "/professional/policies",
    action: "Open booking policies",
  },
  {
    title: "Share your booking page",
    text: "Publish your profile, services and working hours. Share your whole booking page or choose a specific service below. Download its QR code for a business card, social post or appointment card.",
    href: "#share",
    action: "Choose a booking link",
  },
  {
    title: "Keep useful client records",
    text: "Open a client after an appointment has established your booking relationship. Add private service preferences and use the history to find a previous service. Keep sensitive health details in the existing consent-based preparation records.",
    href: "/professional/clients",
    action: "Open your client directory",
  },
  {
    title: "Use your waiting list",
    text: "Clients can request availability for a service, date range and London-time window. A cancelled or rescheduled slot can invite a matching client to check and book. An invitation alone does not hold the appointment. Clients can explicitly claim a short exclusive reservation, release it, or let it expire. Ordinary policy and payment checkout still apply.",
    href: "/professional/business/waiting",
    action: "View waiting-list requests",
  },
  {
    title: "Keep financial records",
    text: "Choose a reporting period, record business expenses, separately record payments actually received outside GLOHAUS, and download PDF or CSV records. Voiding an expense keeps its audit trail. Use your wallet for actual balances and payouts; recorded service value and captured payments are different figures.",
    href: "/professional/business/reports",
    action: "Open financial records",
  },
  {
    title: "Understand your business",
    text: "Review attendance and your busiest days here. The Business Hub adds returning clients, popular services and acquisition sources. Observed capacity starts when recording begins and includes blocks, buffers and supported calendar commitments; unknown earlier periods are not reconstructed. Use the same reporting period when comparing figures.",
    href: "/professional/performance",
    action: "Open your Business Hub",
  },
];

export function BusinessGettingStarted() {
  return (
    <details className="business-start admin-detail-card">
      <summary>Start here: a simple guide to your six business tools</summary>
      <ol>
        {steps.map((step, index) => (
          <li key={step.title}>
            <span className="business-step-number" aria-hidden="true">
              {index + 1}
            </span>
            <div>
              <h2>{step.title}</h2>
              <p>{step.text}</p>
              <Link href={step.href}>{step.action}</Link>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
