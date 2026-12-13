import React from "react";
import { createRoot } from "react-dom/client";
import { GoogleCalendarSelection } from "@/components/google-calendar-selection";
import { IntegrationGuide } from "@/components/integration-guide";
const query = new URLSearchParams(location.search);
document.documentElement.dataset.theme = query.get("theme") || "light";
createRoot(document.getElementById("root")!).render(
  <main
    className="business-connection"
    style={{ padding: 16, maxWidth: 800, margin: "0 auto" }}
  >
    <h1>Google Calendar</h1>
    <GoogleCalendarSelection id="11111111-1111-4111-8111-111111111111" />
    <IntegrationGuide provider="google" available />
  </main>,
);
