// Synthetic, empty records for automatic layout regression only. No live account.
import React from "react";
import { createRoot } from "react-dom/client";
import { ProfessionalDashboard } from "@/components/professional-dashboard";
import { BusinessOverview } from "@/components/professional-business/overview";
import type { WorkspaceOverview } from "@/modules/professional-business/workspace";
const q = new URLSearchParams(location.search);
document.documentElement.dataset.theme = q.get("theme") || "light";
localStorage.setItem("glohaus-theme", document.documentElement.dataset.theme);
const data = {
  collectedDepositsPence: 0,
  waitingRequests: 0,
  report: {
    summary: { netCapturedPence: 0, recordedEarningsPence: 0 },
    retention: { clients: 0, returning: 0 },
    directPayments: { knownOutstandingPence: 0, unreconciledBookings: 0 },
    wallet: { pendingPence: 0 },
    capacity: { occupancyPercent: null },
  },
} as unknown as WorkspaceOverview;
const account = {
  displayName: "Fictional Studio",
  professionalId: "11111111-1111-4111-8111-111111111111",
  authId: "fixture",
  roles: ["professional"],
} as unknown as import("@/modules/accounts/domain").Account;
const dashboard = {
  profile: {
    businessName: "Fictional Studio",
    publicationStatus: "published",
    slug: "fictional-studio",
  },
  stats: {
    newBookings: 0,
    upcomingAppointments: 0,
    activeServices: 1,
    reviewCount: 0,
    rating: null,
    followerCount: 0,
    completedBookings: 0,
    unreadMessages: 0,
    openOrders: 0,
  },
  today: [],
  todayTotal: 0,
  upcoming: [],
  wallet: null,
  live: null,
  access: { status: "verified" },
  referral: null,
  plan: "starter",
  insights: null,
} as unknown as import("@/modules/dashboard/repository").ProfessionalDashboard;
createRoot(document.getElementById("root")!).render(
  <>
    <p className="fixture-notice">
      Automated UI fixture · fictional studio · empty synthetic records
    </p>
    <ProfessionalDashboard
      account={account}
      data={dashboard}
      businessSuiteEnabled
      businessOverview={
        <BusinessOverview
          compact
          data={data}
          from="2026-12-01"
          to="2026-12-15"
        />
      }
    />
  </>,
);
