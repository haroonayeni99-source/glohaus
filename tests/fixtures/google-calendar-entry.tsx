import React from "react";
import { createRoot } from "react-dom/client";
import { GoogleCalendarSelection } from "@/components/google-calendar-selection";
import { OutlookCalendarSelection } from "@/components/outlook-calendar-selection";
import { IntegrationGuide } from "@/components/integration-guide";
const query = new URLSearchParams(location.search);
const outlook = query.get("provider") === "Outlook";
const Selection = outlook ? OutlookCalendarSelection : GoogleCalendarSelection;
document.documentElement.dataset.theme = query.get("theme") || "light";
createRoot(document.getElementById("root")!).render(
  <main
    className="business-connection"
    style={{ padding: 16, maxWidth: 800, margin: "0 auto" }}
  >
    <h1>{outlook ? "Outlook" : "Google"} Calendar</h1>
    <Selection id="11111111-1111-4111-8111-111111111111" />
    <IntegrationGuide provider={outlook ? "outlook" : "google"} available />
  </main>,
);
