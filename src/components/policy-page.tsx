import {
  Children,
  cloneElement,
  isValidElement,
  type ReactNode,
  type ReactElement,
} from "react";
import { policyVersion } from "@/modules/legal/identity";
import "./legal-policies.css";
import { AppIcon } from "./app-icon";
import Link from "@/components/branded-link";
import { PublicHeader } from "@/components/public-header";

export function PolicyPage({
  title,
  summary,
  updated = "26 September 2026",
  children,
  showAppIcon = false,
  publication = "review",
}: {
  showAppIcon?: boolean;
  publication?: "notice" | "review";
  title: string;
  summary: string;
  updated?: string;
  children: React.ReactNode;
}) {
  const sections = Children.toArray(children).map((child, i) => {
    if (
      !isValidElement<{ id?: string; children?: ReactNode }>(child) ||
      child.type !== "section"
    )
      return { child, id: "", title: "" };
    const heading = Children.toArray(child.props.children).find(
      (x) => isValidElement(x) && x.type === "h2",
    ) as ReactElement<{ children: ReactNode }> | undefined;
    const title =
      heading && typeof heading.props.children === "string"
        ? heading.props.children
        : `Section ${i + 1}`;
    const id = child.props.id || `policy-section-${i + 1}`;
    return { child: cloneElement(child, { id }), id, title };
  });
  return (
    <div className="public-shell">
      <PublicHeader />
      <main id="main" className="policy-page">
        <header className="policy-hero">
          {showAppIcon && <AppIcon prominent />}
          <p className="pro-kicker">GLOHAUS POLICY</p>
          <h1>{title}</h1>
          <p className="lead">{summary}</p>
          <p className="policy-updated">
            {publication === "review"
              ? "Draft update for final legal and business-information review · "
              : "Effective "}
            {updated} · Version {policyVersion}
          </p>
          {publication === "review" && (
            <p className="legal-review-note">
              This draft update does not replace previously accepted commercial
              terms. Statutory rights continue to apply.
            </p>
          )}
        </header>

        {sections.filter((s) => s.id).length > 3 && (
          <details className="legal-contents">
            <summary>On this page</summary>
            <ol>
              {sections
                .filter((s) => s.id)
                .map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.title}</a>
                  </li>
                ))}
            </ol>
          </details>
        )}
        <div className="policy-content">{sections.map((s) => s.child)}</div>

        <nav className="policy-links" aria-label="GLOHAUS policies and help">
          <Link href="/legal">Legal &amp; Privacy Centre</Link>
          <Link href="/cookies">Cookies</Link>
          <Link href="/data-rights">Data rights</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/refunds">Refunds & cancellations</Link>
          <Link href="/professional-terms">Professional terms</Link>
          <Link href="/marketplace-terms">Marketplace terms</Link>
        </nav>
      </main>
    </div>
  );
}
