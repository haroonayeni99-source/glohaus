// Synthetic, empty records for automatic layout regression only. No live account.
import React from "react";
import { createRoot } from "react-dom/client";
import { ProfessionalNavigation } from "@/components/professional-navigation";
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
createRoot(document.getElementById("root")!).render(
  <div className="pro-app pro-business-workspace">
    <ProfessionalNavigation
      active="dashboard"
      displayName="Fictional Studio"
      businessSuiteEnabled
    />
    <main id="main" className="pro-main">
      <p>Automated UI fixture · fictional studio · empty synthetic records</p>
      <h1>Good to see you, Fictional Studio.</h1>
      <BusinessOverview data={data} from="2026-12-01" to="2026-12-15" />
    </main>
  </div>,
);
