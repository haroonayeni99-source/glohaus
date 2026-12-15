import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
export type RecordedPayment = {
  id: string;
  booking_id: string | null;
  description: string;
  contact_id: string | null;
  amount_pence: number;
  apply_to_balance: boolean;
  received_on: string;
  method: string;
  note: string;
  voided: boolean;
  voidReason: string | null;
};
export type Settlement = {
  bookingId: string;
  serviceValuePence: number;
  stripeVerifiedServicePence: number | null;
  professionallyRecordedPence: number;
  professionallyAppliedPence: number;
  outstandingPence: number | null;
  requiresReconciliation: boolean;
  records: RecordedPayment[];
};
export type OffplatformReport = {
  knownOutstandingPence: number;
  unreconciledBookings: number;
  receipts: RecordedPayment[];
};
export type HistoricalCapacity = {
  recordingStartedAt: string | null;
  coveredElapsedMinutes: number;
  unknownElapsedMinutes: number;
  availableCapacityMinutes: number;
  occupiedIncludingBuffersMinutes: number;
  unusedCapacityMinutes: number;
  occupancyPercent: number | null;
  observedThrough: string;
  futureExcluded: boolean;
};
export async function bookingSettlement(db: SqlClient, id: string) {
  return (
    await db.query<{ data: Settlement }>(
      "SELECT beauty.my_booking_settlement($1) AS data",
      [id],
    )
  ).rows[0].data;
}
export async function offplatformReport(
  db: SqlClient,
  from: string,
  to: string,
) {
  return (
    await db.query<{ data: OffplatformReport }>(
      "SELECT beauty.my_offplatform_report($1,$2) AS data",
      [from, to],
    )
  ).rows[0].data;
}
export async function historicalCapacity(
  db: SqlClient,
  from: string,
  to: string,
) {
  return (
    await db.query<{ data: HistoricalCapacity }>(
      "SELECT beauty.my_historical_capacity($1,$2) AS data",
      [from, to],
    )
  ).rows[0].data;
}

export async function reviewedRetention(
  db: SqlClient,
  from: string,
  to: string,
) {
  return (
    await db.query<{
      data: {
        reviewedRetainedProceedsPence: number;
        approvedBookings: number;
        pendingReviewBookings: number;
        disputedBookings: number;
      };
    }>("SELECT beauty.my_reviewed_retained_proceeds($1,$2) AS data", [from, to])
  ).rows[0].data;
}
