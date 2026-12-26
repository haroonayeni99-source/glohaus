/** Prospective eligibility rules. A time or wallet label never authorises a transfer. */
export const marketplaceReleaseHours = {
  service: 24,
  physical_product: 48,
  digital_product: 24,
  academy: 24,
} as const;
export type Marketplace = keyof typeof marketplaceReleaseHours;
export type Fulfilment = {
  marketplace: Marketplace;
  verifiedAt: string | null;
  evidenceReference: string | null;
  finalSessionAt?: string | null;
  scheduledEndAt?: string | null;
  rescheduled: boolean;
};
export function earningsEligibility(input: Fulfilment, now = Date.now()) {
  const verified = Date.parse(input.verifiedAt ?? "");
  const finalSession = Date.parse(input.finalSessionAt ?? "");
  const scheduledEnd = input.scheduledEndAt ? Date.parse(input.scheduledEndAt) : null;
  if (input.rescheduled) return { status: "pending", expectedReleaseAt: null } as const;
  if (!input.evidenceReference?.trim() || !Number.isFinite(verified) || verified > now ||
      (scheduledEnd !== null && (!Number.isFinite(scheduledEnd) || scheduledEnd > now || verified < scheduledEnd)) ||
      (input.marketplace === "academy" && (!Number.isFinite(finalSession) || verified < finalSession || finalSession > now)))
    return { status: "under_review", expectedReleaseAt: null } as const;
  const anchor = input.marketplace === "academy" ? finalSession : verified;
  const releaseAt = Math.max(verified, anchor + marketplaceReleaseHours[input.marketplace] * 3600000);
  return { status: now >= releaseAt ? "available" : "pending", expectedReleaseAt: new Date(releaseAt).toISOString() } as const;
}

/** Split cumulative refunds against the immutable commercial snapshot, so repeated
 * partial refunds cannot accumulate rounding differences or invent a new rate. */
export function refundAllocation(grossPence: number, commissionPence: number, refundedBeforePence: number, refundPence: number) {
  if (![grossPence, commissionPence, refundedBeforePence, refundPence].every(v => Number.isSafeInteger(v) && v >= 0) ||
      grossPence === 0 || refundPence === 0 || commissionPence > grossPence || refundPence > grossPence - refundedBeforePence)
    throw new Error("INVALID_REFUND_ALLOCATION");
  const allocatedCommission = (pence: number) => Number((BigInt(commissionPence) * BigInt(pence) * 2n + BigInt(grossPence)) / (2n * BigInt(grossPence)));
  const commissionAdjustmentPence = allocatedCommission(refundedBeforePence + refundPence) - allocatedCommission(refundedBeforePence);
  return { commissionAdjustmentPence, providerAdjustmentPence: refundPence - commissionAdjustmentPence };
}
