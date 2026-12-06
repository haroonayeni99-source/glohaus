import { expect, it } from "vitest";
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import nextConfig from "../next.config";

it.each([
  "/api/v1/professional/connections/instagram/callback?code=fixture&state=fixture",
  "/api/webhooks/instagram/deauthorize",
  "/api/webhooks/instagram/data-deletion",
  "/api/webhooks/instagram/data-deletion/status?code=fixture",
  "/api/calendar/subscription/fixture",
])("keeps sensitive callback and receipt URLs out of referrers: %s", async (path) => {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://www.glohaus.shop${path}`, nextConfig,
  });
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
});

it("preserves the general referrer policy on unrelated pages", async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: "https://www.glohaus.shop/explore", nextConfig,
  });
  expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
});
