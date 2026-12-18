import Link from "@/components/branded-link";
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
      {["data-rights", "complaints"].includes(document) && (
        <section>
          <h2>Start a request</h2>
          <p>
            <Link
              href={
                document === "data-rights"
                  ? "/contact?topic=Privacy%20%26%20data%20request"
                  : "/contact?topic=Complaint%20%2F%20appeal"
              }
            >
              {document === "data-rights"
                ? "Make a privacy or account-closure request"
                : "Raise a complaint"}
            </Link>
          </p>
        </section>
      )}
      {d.sections.map((s, i) => (
        <section id={`section-${i + 1}`} key={s.title}>
          <h2>{s.title}</h2>
          <p>{s.text}</p>
        </section>
      ))}
    </PolicyPage>
  );
}
