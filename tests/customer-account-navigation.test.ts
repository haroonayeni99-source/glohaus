import { describe, expect, it } from "vitest";
import {
  customerAccountLinkGroups,
  customerAccountLinkInGroup,
} from "@/modules/accounts/account-navigation";

describe("customer account navigation", () => {
  it("exposes approved rebooking and waiting-list journeys directly", () => {
    expect(
      customerAccountLinkInGroup(
        "/account/rebooking",
        "Bookings & purchases",
      ),
    ).toBe(true);
    expect(
      customerAccountLinkInGroup("/waiting-list", "Bookings & purchases"),
    ).toBe(true);
  });

  it("keeps account shortcuts in the existing three groups", () => {
    expect(customerAccountLinkGroups.map((group) => group.title)).toEqual([
      "Bookings & purchases",
      "Community & ideas",
      "Account & settings",
    ]);
  });
});
