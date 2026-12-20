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
