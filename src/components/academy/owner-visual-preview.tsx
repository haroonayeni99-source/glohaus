"use client";

import { useState } from "react";
import Link from "@/components/branded-link";
import { releaseCatalogue } from "@/modules/release-control/catalogue";
import { Discovery, Teaching } from "./courses";
import { Bookings, Catalogue, Moderation } from "./management";
import { Workspace, type Overview } from "./shared";
import styles from "./academy.module.css";

const sections = ["Courses", "Learner dashboard", "Trainer registration", "Academy management", "Partnerships", "Release controls"] as const;

const example: Overview = {
  userId: "preview-learner",
  partnersEnabled: false,
  klarnaEnabled: false,
  trainers: [{
    user_id: "preview-trainer",
    kind: "trainer",
    name: "Example training studio",
    evidence: "Fictional example for Owner review. No documents are attached.",
    status: "submitted",
    verified_until: null,
  }],
  courses: [
    {
      id: "preview-braids",
      trainer_id: "preview-trainer",
      trainer_name: "Example training studio",
      title: "Braiding foundations",
      description: "Practise sectioning, tension and three-strand technique using a training mannequin.",
      category: "Braiding",
      qualification: "attendance",
      accreditation: null,
      starts_at: "2027-02-20T10:00:00Z",
      ends_at: "2027-02-20T14:00:00Z",
      venue: "Example venue, London",
      capacity: 8,
      available: 6,
      price_pence: 6500,
      deposit_pence: 2000,
      status: "published",
      revision: 1,
    },
    {
      id: "preview-content",
      trainer_id: "preview-trainer",
      trainer_name: "Example training studio",
      title: "Create short-form beauty content",
      description: "Plan and film a short tutorial with simple lighting and an accessible caption.",
      category: "Content creation",
      qualification: "attendance",
      accreditation: null,
      starts_at: "2027-02-27T10:00:00Z",
      ends_at: "2027-02-27T12:00:00Z",
      venue: "Example venue, London",
      capacity: 10,
      available: 8,
      price_pence: 4500,
      deposit_pence: null,
      status: "published",
      revision: 1,
    },
  ],
  bookings: [{
    id: "preview-booking",
    course_id: "preview-content",
    learner_id: "preview-learner",
    trainer_id: "preview-trainer",
    status: "pending_payment",
    payment_option: "full",
    attendance: null,
  }],
  reviews: [],
  cases: [],
};

const ignoreWrite = async () => false;

export function OwnerVisualPreview() {
  const [section, setSection] = useState<(typeof sections)[number]>("Courses");
  const [managementView, setManagementView] = useState<"applications" | "catalogue">("applications");

  return (
    <main id="main" className={styles.shell}>
      <header>
        <nav className={styles.row} aria-label="Owner destinations">
          <Link href="/admin">Owner Control Centre</Link>
          <Link href="/professional/analytics-preview">Professional analytics</Link>
        </nav>
        <div>
          <p className={styles.badge}>GLOHAUS · Owner only</p>
          <h1>Preview Academy and release controls</h1>
          <p>Explore the interfaces using fictional records. Bookings, applications, payments and release changes are disabled here.</p>
        </div>
      </header>

      <nav className={styles.row} aria-label="Feature preview sections">
        {sections.map((label) => (
          <button type="button" aria-pressed={section === label} key={label} onClick={() => setSection(label)}>
            {label}
          </button>
        ))}
      </nav>

      <Workspace.Provider value={{ data: example, owner: section === "Academy management", busy: false, preview: true, save: ignoreWrite }}>
        {section === "Courses" && <Discovery />}
        {section === "Learner dashboard" && <Bookings />}
        {section === "Trainer registration" && <Teaching />}
        {section === "Academy management" && (
          <>
            <nav className={styles.row} aria-label="Management preview sections">
              <button type="button" aria-pressed={managementView === "applications"} onClick={() => setManagementView("applications")}>Applications</button>
              <button type="button" aria-pressed={managementView === "catalogue"} onClick={() => setManagementView("catalogue")}>Catalogue</button>
            </nav>
            {managementView === "applications" ? <Moderation /> : <Catalogue />}
          </>
        )}
      </Workspace.Provider>

      {section === "Partnerships" && (
        <section>
          <h2>Academy partnerships</h2>
          <p>UK training academies can propose an introduction pilot for adult graduates. Each graduate decides whether to join and completes the usual verification.</p>
          <article>
            <h3>Introduce your academy</h3>
            <p>Include the qualifications and specialities you teach, your location and how you support graduates. Keep student details out of initial enquiries.</p>
            <button disabled type="button">Submit partnership enquiry</button>
          </article>
        </section>
      )}

      {section === "Release controls" && (
        <section>
          <h2>Feature &amp; Release Control</h2>
          <p>These are release recommendations. Live availability settings and audit records require the approved database release.</p>
          <div className={styles.grid}>
            {releaseCatalogue.map((feature) => (
              <article key={feature.id}>
                <h3>{feature.name}</h3>
                <p>Recommended: {feature.recommended.replaceAll("_", " ")}</p>
                <details>
                  <summary>Release checklist</summary>
                  <p>{feature.readiness}</p>
                  <ul>{feature.boundaries.map((item) => <li key={item}>{item}</li>)}</ul>
                </details>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
