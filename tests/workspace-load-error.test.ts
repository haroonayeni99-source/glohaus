import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Customer from "@/app/account/orders/error";
import Orders from "@/app/professional/orders/error";
import Products from "@/app/professional/products/error";
import Services from "@/app/professional/services/error";
import CustomerBookings from "@/app/account/bookings/error";
import ProfessionalBookings from "@/app/professional/bookings/error";
it.each([
  [Customer, "/account/orders"],
  [Orders, "/professional/orders"],
  [Products, "/professional/products"],
  [Services, "/professional/services"],
  [CustomerBookings, "/account/bookings"],
  [ProfessionalBookings, "/professional/bookings"],
] as const)(
  "offers a full reload of the failed read-only page without exposing errors",
  (Component, path) => {
    const html = renderToStaticMarkup(React.createElement(Component));
    expect(html).toContain(`href="${path}"`);
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("records have not been changed");
  },
);
