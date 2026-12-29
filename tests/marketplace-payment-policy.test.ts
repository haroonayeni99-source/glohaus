import { expect, it } from "vitest";
import { earningsEligibility, refundAllocation } from "@/modules/marketplace-payments/policy";
import { marketplacePaymentIntent } from "@/modules/marketplace-payments/checkout";
const verifiedAt = "2027-01-01T12:00:00Z";
it.each([ ["service",24], ["physical_product",48], ["digital_product",24], ["academy",24] ] as const)("calculates %s eligibility independently of bank settlement", (marketplace,hours) => {
  const input = { marketplace, verifiedAt, finalSessionAt: verifiedAt, evidenceReference: "verified-event", rescheduled: false };
  const release = Date.parse(verifiedAt) + hours * 3600000;
  expect(earningsEligibility(input,release-1).status).toBe("pending");
  expect(earningsEligibility(input,release)).toEqual({status:"available",expectedReleaseAt:new Date(release).toISOString()});
  expect(earningsEligibility({...input,rescheduled:true},release).status).toBe("pending");
  expect(earningsEligibility({...input,evidenceReference:null},release).status).toBe("under_review");
});
it("allows Academy completion without learner confirmation but requires the final session and actual evidence", () => {
  expect(earningsEligibility({marketplace:"academy",verifiedAt:"2027-01-03T12:00:00Z",finalSessionAt:verifiedAt,evidenceReference:"check-in and completion",rescheduled:false},Date.parse("2027-01-03T12:00:00Z")).status).toBe("available");
  expect(earningsEligibility({marketplace:"academy",verifiedAt,finalSessionAt:"invalid",evidenceReference:"event",rescheduled:false}).status).toBe("under_review");
});
it("preserves immutable commission across repeated partial refunds and the final remainder", () => {
  const first = refundAllocation(10010,2503,0,3300);
  const second = refundAllocation(10010,2503,3300,3300);
  const last = refundAllocation(10010,2503,6600,3410);
  expect(first.commissionAdjustmentPence+second.commissionAdjustmentPence+last.commissionAdjustmentPence).toBe(2503);
  expect(first.providerAdjustmentPence+second.providerAdjustmentPence+last.providerAdjustmentPence).toBe(7507);
  expect(() => refundAllocation(100,25,90,11)).toThrow();
});
it.each(["booking","shop","academy"] as const)("creates a %s platform charge without an automatic provider transfer", group => {
  expect(marketplacePaymentIntent(group,"reference",{source:"server"})).toEqual({transfer_group:group+"_reference",metadata:{source:"server"}});
});
