import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("view=professional"),
  usePathname: () => "/account/bookings/example",
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
import { CommunicationShell } from "@/components/communication-shell";
import { PageNavigation } from "@/components/persistent-navigation";
import { PublicHeader } from "@/components/public-header";
function renderMode(professional: boolean, explicitMode?: boolean) {
  const props = {
    messages: false,
    customerActive: "bookings",
    canUseProfessional: professional,
    professionalMode: explicitMode,
    professionalNavigation: React.createElement("header", {
      "data-professional-header": true,
    }),
  } as React.ComponentProps<typeof CommunicationShell>;
  return renderToStaticMarkup(
    React.createElement(
      CommunicationShell,
      props,
      professional
        ? React.createElement(
            PageNavigation,
            null,
            React.createElement("header", { "data-duplicate-header": true }),
          )
        : React.createElement(PublicHeader),
    ),
  );
}
it.each([true, false])(
  "keeps one authorized chrome on mixed-role details: professional=%s",
  (professional) => {
    const html = renderMode(professional, professional);
    expect(html.match(/<header\b/g)).toHaveLength(1);
    expect(html.includes("data-professional-header")).toBe(professional);
    expect(html).not.toContain("data-duplicate-header");
  },
);
it("cannot select professional chrome from query flags without server permission", () => {
  const html = renderMode(false);
  expect(html).not.toContain("data-professional-header");
  expect(html.match(/<header\b/g)).toHaveLength(1);
});
