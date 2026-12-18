import { supportTopics } from "@/modules/support/domain";
// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vitest";
vi.mock("next/navigation", () => ({
  usePathname: () => "/privacy",
  useRouter: () => ({ refresh() {} }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
import Privacy from "@/app/privacy/page";
import LegalCentre from "@/app/legal/page";
import { legalDocuments } from "@/modules/legal/documents";
import { LegalDocument } from "@/components/legal-document";
it("identifies the application and confirmed controller before optional analytics, with public rights contact", () => {
  const html = renderToStaticMarkup(React.createElement(Privacy));
  expect(html).toContain("Haroon Ayeni");
  expect(html).toContain("sole trader");
  expect(html).toContain("glohausuk@gmail.com");
  expect(html.indexOf("GLOHAUS and its legal operator")).toBeLessThan(
    html.indexOf("Optional website engagement analytics"),
  );
  expect(html).toContain("user.info.basic");
  expect(html).toContain("video.list");
  expect(html).toContain("awaiting production approval");
  expect(html).toContain("18 December 2026");
  expect(html).not.toContain("Draft update");
  expect(html).not.toMatch(/Blackthorne|Cator Street|SE15 6PD|GLOHAUS Ltd/i);
  expect(html).toContain("On this page");
  expect(html).toContain('href="#tiktok"');
  expect(html).toContain('id="tiktok"');
});
it("publishes honest retention/withdrawal disclosures rather than automatic-erasure or compliance guarantees", () => {
  const html = renderToStaticMarkup(React.createElement(Privacy));
  expect(html).toContain("hiding is not represented as erasure");
  expect(html).toContain("does not itself delete records");
  expect(html).toContain("Article 9");
  expect(html).toContain("not all publicly available");
});
it("indexes the consolidated documents and marks contractual updates as drafts while preserving notices", () => {
  const centre = renderToStaticMarkup(React.createElement(LegalCentre));
  for (const key of Object.keys(legalDocuments))
    expect(centre).toContain(`href="/${key}"`);
  for (const key of Object.keys(
    legalDocuments,
  ) as (keyof typeof legalDocuments)[]) {
    const html = renderToStaticMarkup(
      React.createElement(LegalDocument, { document: key }),
    );
    expect(html).toContain("On this page");
    expect(html).toContain('href="/legal"');
    if (key === "customer-terms") expect(html).toContain("Draft update");
    if (key === "complaints") {
      const href = html.match(/href="([^"]*topic=Complaint[^"]*)"/)?.[1];
      expect(href).toBeTruthy();
      expect(supportTopics).toContain(
        new URL(href!, "https://www.glohaus.shop").searchParams.get("topic"),
      );
    }
  }
});
