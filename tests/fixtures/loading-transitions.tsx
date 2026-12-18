// Controlled Suspense regression only: synthetic pages; no live account/provider calls.
import React, { Suspense, useState, use } from "react";
import { createRoot } from "react-dom/client";
import { ProfessionalNavigation } from "@/components/professional-navigation";
import { NavigationContent } from "@/components/persistent-navigation";
import { LoadingSkeleton } from "@/components/loading-system";
const query = new URLSearchParams(location.search);
document.documentElement.dataset.theme = query.get("theme") || "light";
history.replaceState(null, "", `/professional/clients?${query}`);
function Content({
  area,
  operation,
}: {
  area: string;
  operation: Promise<void> | null;
}) {
  if (operation) use(operation);
  return (
    <main id="main" className="pro-main pro-list-page" data-completed-content>
      <h1>{area}</h1>
      <p>Controlled layout fixture · no account data</p>
      <ProfessionalNavigation
        active="clients"
        displayName="Synthetic fixture"
      />
      <section className="pro-panel">
        <h2>
          {area === "Clients"
            ? "Find a client"
            : area === "Services"
              ? "Services & prices"
              : "Wallet balances"}
        </h2>
        <p>No synthetic appointments or payments are processed.</p>
      </section>
    </main>
  );
}
function Demo() {
  const [area, setArea] = useState("Clients");
  const [pending, setPending] = useState(false);
  const [operation, setOperation] = useState<Promise<void> | null>(null);
  function navigate(next: string) {
    history.replaceState(
      null,
      "",
      `/professional/${next.toLowerCase()}?${query}`,
    );
    setPending(true);
    const request = fetch("/fixture-ready").then(() => {
      setPending(false);
    });
    setOperation(request);
    setArea(next);
  }
  return (
    <div className="pro-app pro-persistent-workspace">
      <ProfessionalNavigation
        active="clients"
        displayName="Synthetic fixture"
      />
      <NavigationContent>
        <nav aria-label="Regression destinations" style={{ padding: 16 }}>
          <small style={{ display: "block", marginBottom: 8 }}>
            Automated layout fixture · synthetic data · controlled test delay
          </small>
          {["Clients", "Services", "Wallet"].map((name) => (
            <button key={name} onClick={() => navigate(name)}>
              {name}
            </button>
          ))}
        </nav>
        {pending && (
          <span
            className="gh-navigation-flow"
            aria-label="Loading page"
            role="status"
          />
        )}
        <Suspense
          fallback={
            <main id="main" className="pro-main pro-list-page">
              <LoadingSkeleton
                layout={
                  area === "Services"
                    ? "services"
                    : area === "Wallet"
                      ? "finance"
                      : "list"
                }
              />
            </main>
          }
        >
          <Content area={area} operation={operation} />
        </Suspense>
      </NavigationContent>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Demo />);
