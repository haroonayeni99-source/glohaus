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
it("preserves the submitted name/value and disables repeat server-action submits only while pending", () => {
  state.pending = false;
  state.data = null;
  let html = renderToStaticMarkup(
    React.createElement(PendingSubmitButton, {
      name: "state",
      value: "approved",
      children: "Approve",
    }),
  );
  expect(html).toContain('name="state"');
  expect(html).toContain('value="approved"');
  expect(html).not.toContain('disabled=""');
  state.pending = true;
  state.data = new FormData();
  state.data.set("state", "approved");
  html = renderToStaticMarkup(
    React.createElement(PendingSubmitButton, {
      name: "state",
      value: "approved",
      children: "Approve",
    }),
  );
  expect(html).toContain('disabled=""');
  expect(html).toContain('aria-busy="true"');
  const other = renderToStaticMarkup(
    React.createElement(PendingSubmitButton, {
      name: "state",
      value: "cancelled",
      children: "Cancel",
    }),
  );
  expect(other).toContain('disabled=""');
  expect(other).toContain('aria-busy="false"');
  state.pending = false;
  state.data = null;
  html = renderToStaticMarkup(
    React.createElement(PendingSubmitButton, { children: "Save" }),
  );
  expect(html).not.toContain('disabled=""');
  expect(html).not.toContain("gh-action-content");
});
