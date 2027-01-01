// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
vi.mock("next/image", () => ({
  default: ({
    unoptimized,
    ...props
  }: { unoptimized?: boolean } & React.ImgHTMLAttributes<HTMLImageElement>) => {
    expect(unoptimized).toBe(true);
    return React.createElement("img", props);
  },
}));
import { ApplicationEvidence } from "@/components/application-evidence";
it("loads evidence only on request and recovers from failed authenticated image delivery", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        React.createElement(ApplicationEvidence, {
          applicationId: "application-id",
          fileId: "file-id",
          caption: "Qualification evidence",
        }),
      ),
    );
    expect(host.querySelector("img")).toBeNull();
    await act(async () => host.querySelector("button")!.click());
    expect(host.querySelector("img")!.getAttribute("src")).toBe(
      "/api/v1/support/application-id/evidence/file-id?attempt=0",
    );
    await act(async () =>
      host.querySelector("img")!.dispatchEvent(new Event("error")),
    );
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((x) => x.textContent === "Retry evidence")!
        .click(),
    );
    expect(host.querySelector("img")!.getAttribute("src")).toContain(
      "attempt=1",
    );
    await act(async () => host.querySelector("button")!.click());
    expect(host.querySelector("img")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
