import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  pending: false,
  data: null as FormData | null,
}));
vi.mock("react-dom", async (original) => ({
  ...(await original<typeof import("react-dom")>()),
  useFormStatus: () => state,
}));
import { PendingSubmitButton } from "@/components/pending-submit-button";
it("preserves submit payloads and disables repeat server actions only while pending", () => {
  const render = (value: string) =>
    renderToStaticMarkup(
      React.createElement(PendingSubmitButton, { name: "state", value }, value),
    );
  state.pending = false;
  state.data = null;
  let html = render("approved");
  expect(html).toContain('name="state"');
  expect(html).toContain('value="approved"');
  expect(html).not.toContain('disabled=""');
  state.pending = true;
  state.data = new FormData();
  state.data.set("state", "approved");
  html = render("approved");
  expect(html).toContain('disabled=""');
  expect(html).toContain('aria-busy="true"');
  const other = render("cancelled");
  expect(other).toContain('disabled=""');
  expect(other).toContain('aria-busy="false"');
  state.pending = false;
  state.data = null;
  html = renderToStaticMarkup(
    React.createElement(PendingSubmitButton, null, "Save"),
  );
  expect(html).not.toContain('disabled=""');
  expect(html).not.toContain("gh-action-content");
});
