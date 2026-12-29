// @vitest-environment jsdom
import { createElement as el, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OwnerServiceAdjudication } from "@/components/owner-service-adjudication";
import { OwnerProductAdjudication } from "@/components/owner-product-adjudication";
import { OwnerReleaseControls } from "@/components/owner-release-controls";
import { OwnerApplications } from "@/components/owner-applications";
import { releaseCatalogue } from "@/modules/release-control/catalogue";
import type { SupportRequest } from "@/modules/support/domain";
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
let root: Root, host: HTMLDivElement;
const send = vi.fn();
const ok = (body: unknown) => ({ ok: true, json: async () => body });
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", send);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  send.mockReset();
  router.refresh.mockReset();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
function btn(name: string) {
  return Array.from(host.querySelectorAll("button")).find((el) =>
    el.textContent?.includes(name),
  )!;
}
async function set(selector: string, value: string) {
  const el = host.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(el),
      "value",
    )!.set!.call(el, value);
    el.dispatchEvent(
      new Event(el.tagName === "SELECT" ? "change" : "input", {
        bubbles: true,
      }),
    );
  });
}
it.each([
  ["order", "orderId", OwnerProductAdjudication, "product"],
  ["booking", "bookingId", OwnerServiceAdjudication, "service"],
] as const)(
  "%s reserves one immutable GBP remedy across interrupted, unconfirmed and pending responses",
  async (kind, field, Form, route) => {
    send.mockResolvedValueOnce(
      ok([{ id: "evidence", kind, originalId: "order" }]),
    );
    await act(async () => root.render(el(Form)));
    await set("select", "evidence");
    await set("textarea", "Evidence checked against receipt");
    for (const invalid of [
      "0",
      "0.00",
      "9.001",
      "1.0e2",
      "99999999999999999",
    ]) {
      await set("input", invalid);
      await act(async () => btn("Authorise").click());
      expect(send).toHaveBeenCalledOnce();
    }
    await set("input", "9.08");
    send
      .mockRejectedValueOnce(Error("offline"))
      .mockResolvedValueOnce(ok({ saved: true }))
      .mockResolvedValueOnce(ok({ saved: true, status: "pending" }))
      .mockResolvedValueOnce(ok({ saved: true, status: "succeeded" }));
    const submit = btn("Authorise");
    await act(async () => {
      submit.click();
      submit.click();
    });
    expect(send).toHaveBeenCalledTimes(2);
    expect(host.querySelector("fieldset")!.disabled).toBe(true);
    for (let n = 0; n < 3; n++) {
      expect(btn("Start a separate")).toBeUndefined();
      await act(async () => btn("Reconcile").click());
      if (!n) expect(host.textContent).toContain("Unable to confirm");
    }
    const attempts = send.mock.calls.slice(1).map((c) => c[1].body);
    expect(attempts).toHaveLength(4);
    expect(
      send.mock.calls
        .slice(1)
        .every(
          (call) =>
            call[0] === "/api/v1/admin/" + route + "-refunds/adjudications",
        ),
    ).toBe(true);
    expect(JSON.parse(attempts[0])).not.toHaveProperty(
      kind === "order" ? "bookingId" : "orderId",
    );
    expect(new Set(attempts).size).toBe(1);
    expect(JSON.parse(attempts[0])).toMatchObject({
      amountPence: 908,
      [field]: "order",
      caseId: "evidence",
      requestId: expect.any(String),
    });
    expect(host.textContent).toContain("provider confirmed");
    await act(async () => btn("Start a separate").click());
    expect(host.querySelector("input")!.value).toBe("");
    expect(host.querySelector("fieldset")!.disabled).toBe(false);
  },
);
it("does not allow separate remedies after a provider failure", async () => {
  send
    .mockResolvedValueOnce(
      ok([{ id: "c", kind: "order", originalId: "original" }]),
    )
    .mockResolvedValueOnce(ok({ saved: true, status: "failed" }));
  await act(async () => root.render(el(OwnerProductAdjudication)));
  await set("select", "c");
  await set("input", "2");
  await set("textarea", "Verified case evidence");
  await act(async () => btn("Authorise").click());
  expect(btn("Start a separate")).toBeUndefined();
  expect(host.textContent).toContain("reserved for reconciliation");
});
const overview = {
  settings: [{ feature: releaseCatalogue[0].id, revision: 5, mode: "hidden" }],
  invitations: [],
  audit: [],
};
it.each([{}, { revision: 5 }, { revision: 12 }])(
  "requires the next exact release revision, not just HTTP success %j",
  async (ack) => {
    send.mockResolvedValueOnce(ok(overview)).mockResolvedValueOnce(ok(ack));
    await act(async () =>
      root.render(el(OwnerReleaseControls, { enabled: true })),
    );
    await set("textarea", "Check and retain restrictions");
    await act(async () => btn("Save mode").click());
    expect(host.textContent).toContain("could not be confirmed");
    expect(host.querySelector("fieldset")!.disabled).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  },
);
it("remains read-only when release controls have not been activated", async () => {
  send.mockResolvedValueOnce(ok(overview));
  await act(async () =>
    root.render(el(OwnerReleaseControls, { enabled: false })),
  );
  expect(host.querySelector("fieldset")!.disabled).toBe(true);
  await act(async () => btn("Save mode").click());
  expect(send).toHaveBeenCalledOnce();
});
it("does not imply trainer approval on an empty receipt, and validates requests for details", async () => {
  const request = {
    id: "test",
    name: "Studio",
    reference: "Academy application: independent trainer",
    status: "open",
    message: "Applied",
    created_at: "2026-12-01T00:00:00Z",
    email: "studio@example.test",
  } as unknown as SupportRequest;
  await act(async () =>
    root.render(
      el(OwnerApplications, { requests: [request], history: [], ready: true }),
    ),
  );
  const form = host.querySelector("form")!;
  const submit = (decision: string) =>
    form.dispatchEvent(
      new SubmitEvent("submit", {
        bubbles: true,
        cancelable: true,
        submitter: form.querySelector<HTMLButtonElement>(
          '[value="' + decision + '"]',
        )!,
      }),
    );
  await act(async () => {
    submit("awaiting_information");
  });
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(ok({})).mockResolvedValueOnce(ok({ saved: true }));
  await act(async () => {
    submit("approved");
    submit("approved");
  });
  expect(send).toHaveBeenCalledOnce();
  expect(router.refresh).not.toHaveBeenCalled();
  expect(host.textContent).toContain("could not be confirmed");
  await act(async () => {
    submit("declined");
  });
  expect(router.refresh).toHaveBeenCalledOnce();
  expect(JSON.parse(send.mock.calls[1][1].body)).toMatchObject({
    decision: "declined",
    revision: 0,
  });
});

it("refreshes persisted controls only after receiving the expected revision", async () => {
  const next = {
    ...overview,
    settings: [{ ...overview.settings[0], revision: 6, mode: "paused" }],
  };
  send
    .mockResolvedValueOnce(ok(overview))
    .mockResolvedValueOnce(ok({ revision: 6 }))
    .mockResolvedValueOnce(ok(next));
  await act(async () =>
    root.render(el(OwnerReleaseControls, { enabled: true })),
  );
  await set("textarea", "Temporarily pause new purchases");
  await set("label:nth-of-type(2) select", "paused");
  await act(async () => btn("Save mode").click());
  expect(JSON.parse(send.mock.calls[1][1].body)).toMatchObject({
    mode: "paused",
    revision: 5,
  });
  expect(host.textContent).toContain("recorded in the Owner audit");
  expect(host.querySelector("textarea")!.value).toEqual("");
});
