// Synthetic source for rendering the actual previous report component, not live results.
import { analyticsFixture } from "./professional-analytics-data";
export async function pageAccount() {
  return {
    account: {
      authId: "fixture",
      professionalId: "11111111-1111-4111-8111-111111111111",
    },
    error: null,
  };
}
export async function withIdentity(
  _authId: string,
  work: (db: unknown) => unknown,
) {
  return work({});
}
export async function businessReport() {
  const d = analyticsFixture();
  return {
    summary: {
      grossBookedServiceValuePence: d.totals.gross,
      capturedPence: d.totals.captured,
      refundedPence: 0,
      netCapturedPence: d.totals.captured,
      recordedEarningsPence: d.totals.earnings,
      expensesPence: 0,
      earningsAfterRecordedExpensesPence: d.totals.earnings,
      quotedCommissionPence: 0,
      quotedProcessingPence: 0,
      requestedDepositsPence: d.totals.deposits,
      scheduledRemainingPence: 0,
      waitingListNetCapturedPence: 0,
      recordedRetainedProceedsPence: 0,
      completed: d.totals.completed,
      cancelled: d.totals.cancelled,
      noShows: d.totals.noShows,
      averageCompletedAppointmentValuePence: d.totals.average,
      scheduleOccupancyPercent: null,
      unusedScheduleMinutes: 0,
      returningClients: d.totals.returningCustomers,
      clients: 16,
      futureRebookedClients: 0,
      waitingListCompletedBookings: 0,
      services: [],
      times: [],
      sources: [],
    },
    policyProtection: {
      reviewedRetainedProceedsPence: 0,
      approvedBookings: 0,
      pendingReviewBookings: 0,
      disputedBookings: 0,
    },
    capacity: {
      recordingStartedAt: null,
      availableCapacityMinutes: 0,
      occupiedIncludingBuffersMinutes: 0,
      unusedCapacityMinutes: 0,
      occupancyPercent: null,
      coveredElapsedMinutes: 0,
      unknownElapsedMinutes: 0,
    },
    retention: {
      returning: 9,
      clients: 16,
      rebooked: 0,
      cohortReturned: 5,
      cohortClients: 8,
    },
    serviceEarnings: [],
    months: [],
    methodology: [
      "Synthetic visual fixture only; actual original report component.",
    ],
    directPayments: {
      knownOutstandingPence: 17000,
      unreconciledBookings: 1,
      receipts: [],
    },
    wallet: {},
    payouts: {},
  };
}
