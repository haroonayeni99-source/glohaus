import { it, expect } from "vitest";
import { acquisitionFeatures as route } from "@/modules/release-control/routes";
it.each([
  ["/api/v1/academy", "POST"],
  ["/academy/bookings", "GET"],
  ["/api/v1/academy", "GET"],
  ["/api/v1/waiting-list", "DELETE"],
  ["/api/v1/professional/live/end", "POST"],
  ["/api/v1/bookings/id/policy", "POST"],
  ["/api/webhooks/stripe", "POST"],
  ["/api/v1/professional/orders/refunds", "POST"],
  ["/account/orders", "GET"],
  ["/api/v1/professional/connections", "POST"],
  ["/admin/releases", "GET"],
])("leaves %s to its own action and authorisation checks", (path, method) => {
  expect(route(path, method)).toEqual([]);
});
it.each([
  ["/api/v1/bookings", "marketplace-services"],
  ["/api/v1/shop/checkout", "marketplace-products"],
  ["/professional/connections/google/calendars", "google-calendar"],
  ["/api/v1/professional/connections/outlook/callback", "microsoft-calendar"],
  ["/api/v1/professional/business/booking-qr", "business-sharing"],
  ["/academy", "academy"],
  ["/professional/business/analytics", "business-analytics"],
  ["/api/v1/waiting-list", "business-waiting"],
  ["/p/studio/services/1", "marketplace-services"],
])("restricts %s", (path, key) => expect(route(path, "POST")).toContain(key));

it.each([
  "/academy/courses/course-id",
  "/academy/train/author",
  "/academy/trainers/trainer-id",
  "/api/v1/professional/live/start",
  "/api/v1/live/session/token",
])("guards nested acquisition path %s", (path) => {
  expect(route(path, "GET")).toEqual([
    path.includes("live") ? "live" : "academy",
  ]);
});

import { academyBrowsingPath } from "@/modules/release-control/routes";
it.each([
  "/academy",
  "/academy/",
  "/academy/courses/course-id",
  "/academy/trainers/trainer-id",
])("recognises independent public read page %s", (path) => {
  expect(academyBrowsingPath(path, "GET")).toBe(true);
  expect(academyBrowsingPath(path, "HEAD")).toBe(true);
  expect(academyBrowsingPath(path, "POST")).toBe(false);
});
it.each([
  "/academy/train",
  "/academy/bookings",
  "/academy/wallet",
  "/academy/courses/course-id/edit",
  "/api/v1/academy",
  "/api/academy/checkout",
])("never bypasses an operational path %s", (path) => {
  expect(academyBrowsingPath(path, "GET")).toBe(false);
});

it("delegates partnership information to its server browsing policy without bypassing application acquisition", () => {
  expect(academyBrowsingPath("/academies", "GET")).toBe(true);
  expect(academyBrowsingPath("/academies", "POST")).toBe(false);
  expect(academyBrowsingPath("/professional/applications", "GET")).toBe(false);
});
it("keeps only the professional intake redirect independent of Academy operational gates", () => {
  for (const method of ["GET", "HEAD"]) {
    expect(route("/academy/train/?source=catalogue", method)).toEqual([]);
    expect(route("/academy/train/manage", method)).toEqual(["academy"]);
  }
  expect(route("/academy/train", "POST")).toEqual(["academy"]);
  expect(academyBrowsingPath("/academy/train", "GET")).toBe(false);
});
