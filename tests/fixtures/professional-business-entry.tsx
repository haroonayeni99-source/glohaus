import React from "react";
import { createRoot } from "react-dom/client";
import {
  ClientNotes,
  ExpenseForm,
  ShareBooking,
  WaitingListForm,
} from "@/components/professional-business/forms";
const q = new URLSearchParams(location.search);
document.documentElement.dataset.theme = q.get("theme") || "light";
createRoot(document.getElementById("root")!).render(
  <main
    className="pro-main pro-management-page professional-business-page"
    style={{ padding: 16, maxWidth: 900, margin: "0 auto" }}
  >
    <h1>Professional business tools · fictional UI fixture</h1>
    <h2>Private client notes</h2>
    <ClientNotes
      id="11111111-1111-4111-8111-111111111111"
      note="Initial private fixture note"
      version={0}
    />
    <h2>Expense records</h2>
    <ExpenseForm />
    <h2>Share your booking page</h2>
    <ShareBooking url="https://www.glohaus.shop/p/fictional-validation-studio" />
    <h2>Waiting list</h2>
    <WaitingListForm serviceId="11111111-1111-4111-8111-111111111111" />
  </main>,
);
