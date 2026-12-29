// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const navigation = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
import { IssueCertificate } from "@/components/academy/certificate-actions";
import { LearnerReviewForm } from "@/components/academy/learner-review";
import { Submit, Workspace, type Overview } from "@/components/academy/trainer-forms";
let root: Root, host: HTMLDivElement;
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
it("shows a recoverable failure when certificate issuance lacks a confirmed certificate", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
  await act(async () => root.render(React.createElement(IssueCertificate, { bookingId: "booking" })));
  await act(async () => host.querySelector("button")!.click());
  expect(host.textContent).toContain("Certificate could not be confirmed");
  expect(navigation.push).not.toHaveBeenCalled();
  expect(host.querySelector("button")!.disabled).toBe(false);
});
it("refreshes learner booking details only after a saved review", async () => {
  const fetch = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
  vi.stubGlobal("fetch", fetch);
  await act(async () => root.render(React.createElement(LearnerReviewForm, { bookingId: "booking" })));
  const submit = () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await act(async () => { submit(); });
  expect(navigation.refresh).not.toHaveBeenCalled();
  await act(async () => { submit(); });
  expect(navigation.refresh).toHaveBeenCalledOnce();
  expect(JSON.parse(fetch.mock.calls[1][1].body).booking_id).toBe("booking");
});
it("explains invalid draft construction instead of silently swallowing it", async () => {
  const save = vi.fn();
  const data = { userId: "trainer", trainers: [], courses: [], partnersEnabled: false } as Overview;
  await act(async () => root.render(React.createElement(Workspace.Provider, { value: { data, busy: false, save } },
    React.createElement(Submit, { label: "Save draft", build: () => { throw new RangeError("Invalid time value"); } }))));
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  expect(host.textContent).toContain("Check the form details and session dates");
  expect(save).not.toHaveBeenCalled();
});
