// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { BookingPicker } from "@/components/booking-picker";
import { defaultPolicy } from "@/modules/policies/domain";
vi.mock("next/link", () => ({ default: (p: object) => React.createElement("a", p) }));
const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
const startsAt = `${date}T12:00:00.000Z`;
const policy = { token: "d".repeat(32), rules: defaultPolicy, pricePence: 5000, depositPence: 1500, bookingFeePence: 100, fullPrepayment: false, requiredDepositPence: 1500, paymentRequirement: "deposit_or_full", generalCustomRules: "", serviceCustomRules: "", timezone: "Europe/London" };
const success = (url: unknown) => Response.json(String(url).includes("/policies?") ? { policy, earlyServiceBefore: new Date(0).toISOString() } : { slots: [startsAt] });
let cleanup = async () => {};
afterEach(async () => { await cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
async function setup(fetcher = vi.fn(async (url: unknown) => success(url))) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", fetcher);
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  cleanup = async () => { await act(async () => root.unmount()); host.remove(); };
  await act(async () => root.render(React.createElement(BookingPicker, { services: [{ id: "11111111-1111-4111-8111-111111111111", professional_id: "fixture", name: "Test service", description: "", price_pence: 5000, deposit_pence: 1500, duration_minutes: 60 }], ready: true, returnPath: "/p/fixture", professionalName: "Fixture", bookingFeePence: 100, verificationStatus: "verified" })));  return { host, fetcher };
}
const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find(b => b.textContent?.trim() === name)!;
it("preserves available times and the selected time when the same date is clicked again", async () => {
  const { host, fetcher } = await setup();
  const day = host.querySelector<HTMLButtonElement>(`button[aria-label^="${date}"]`)!;
  await act(async () => day.click());
  const time = host.querySelector<HTMLButtonElement>(".booking-times button")!;
  await act(async () => time.click());
  expect(button(host, "Continue").disabled).toBe(false);
  const calls = fetcher.mock.calls.length;
  await act(async () => day.click());
  expect(host.textContent).not.toContain("Checking availability");
  expect(host.querySelector('.booking-times button[aria-pressed="true"]')).not.toBeNull();
  expect(button(host, "Continue").disabled).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(calls);
  await act(async () => button(host, "Continue").click());
  expect(host.textContent).toContain("Review before you confirm");
  expect(fetcher.mock.calls.some(([url]) => String(url) === "/api/v1/bookings")).toBe(false);
});
it("allows a failed policy request to be retried before the blocked Continue button", async () => {
  let failed = false;
  const fetcher = vi.fn(async (url: unknown) => { if (String(url).includes("/policies?") && !failed) { failed = true; return Response.json({ error: { message: "Booking details unavailable" } }, { status: 503 }); } return success(url); });
  const { host } = await setup(fetcher);
  await act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label^="${date}"]`)!.click());
  await act(async () => host.querySelector<HTMLButtonElement>(".booking-times button")!.click());
  expect(button(host, "Continue").disabled).toBe(true);
  const retry = button(host, "Retry payment details");
  expect(retry).toBeDefined();
  await act(async () => retry.click());
  expect(button(host, "Continue").disabled).toBe(false);
});
it("recovers a failed availability request on the same date without requiring another date", async () => {
  let failed = false;
  const fetcher = vi.fn(async (url: unknown) => { if (String(url).includes("/availability?") && !failed) { failed = true; throw Error("offline"); } return success(url); });
  const { host } = await setup(fetcher);
  await act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label^="${date}"]`)!.click());
  expect(button(host, "Continue").disabled).toBe(true);
  const retry = button(host, "Retry available times");
  expect(retry).toBeDefined();
  await act(async () => retry.click());
  expect(host.querySelector(".booking-times button")).not.toBeNull();
  await act(async () => host.querySelector<HTMLButtonElement>(".booking-times button")!.click());
  expect(button(host, "Continue").disabled).toBe(false);
});

it("turns stalled requests into recoverable errors when the request deadline expires", async () => {
  const deadline = new AbortController();
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
  const fetcher = vi.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
  }));
  const { host } = await setup(fetcher);
  await act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label^="${date}"]`)!.click());
  expect(host.textContent).toContain("Checking availability");
  await act(async () => deadline.abort(new DOMException("Timed out", "TimeoutError")));
  expect(host.textContent).not.toContain("Checking availability");
  expect(host.textContent).not.toContain("Loading booking and payment details");
  expect(button(host, "Retry payment details")).toBeDefined();
  expect(button(host, "Retry available times")).toBeDefined();
  expect(button(host, "Continue").disabled).toBe(true);
});
