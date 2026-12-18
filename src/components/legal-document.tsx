import { PolicyPage } from "./policy-page";
import { legalDocuments } from "@/modules/legal/documents";
import { policyDate } from "@/modules/legal/identity";
export function LegalDocument({
  document,
}: {
  document: keyof typeof legalDocuments;
}) {
  const d = legalDocuments[document];
  return (
    <PolicyPage
      title={d.title}
      summary={d.summary}
      updated={policyDate}
      showAppIcon
      publication={
        ["cookies", "data-rights", "integrations-privacy"].includes(document)
          ? "notice"
          : "review"
      }
    >
      {d.sections.map((s, i) => (
        <section id={`section-${i + 1}`} key={s.title}>
          <h2>{s.title}</h2>
          <p>{s.text}</p>
        </section>
      ))}
    </PolicyPage>
  );
}
