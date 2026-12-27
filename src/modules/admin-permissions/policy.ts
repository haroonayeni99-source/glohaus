// Owner-only powers are deliberately absent from delegated capabilities.
export const adminPermissions = [
  "applications.view",
  "professionals.approve",
  "trainers.approve",
  "documents.review",
  "professionals.suspend",
  "courses.manage",
  "certificates.review",
  "enquiries.manage",
  "complaints.manage",
  "refunds.authorise",
  "content.moderate",
] as const;
export type AdminPermission = (typeof adminPermissions)[number];
export const initialRefundLimits = {
  perTransactionPence: 5000,
  perAdminDayPence: 15000,
} as const;
export function meaningfulAdminReason(value: string) {
  return (
    value.trim().length >= 10 &&
    new Set(
      value
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, " ")
        .split(/\s+/)
        .filter(Boolean),
    ).size >= 3
  );
}
