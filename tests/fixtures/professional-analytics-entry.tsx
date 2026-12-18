// Design/review fixture. Synthetic analytics are never evidence of live business results.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { AnalyticsView } from "@/components/professional-analytics/analytics-view";
import { WorkspaceSwitcher } from "@/components/professional-analytics/workspace-switcher";
import { WorkspaceNavigation } from "@/components/professional-business/workspace-navigation";
import { Brand } from "@/components/brand";
import { DesktopCustomerHome } from "@/components/desktop-customer-home";
import { MobileCustomerHome } from "@/components/mobile-customer-home";
import { ProfessionalProfile } from "@/components/professional-profile";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
import { profileExamples } from "@/modules/professionals/examples";
import { analyticsFixture } from "./professional-analytics-data";
const q = new URLSearchParams(location.search);
document.documentElement.dataset.theme = q.get("theme") || "light";
history.replaceState(null, "", "/professional/business/analytics?" + q);
const data = analyticsFixture(),
  example = profileExamples[0];
function Demo() {
  const [space, setSpace] = useState("hub");
  return (
    <div
      onClickCapture={(e) => {
        const link = (e.target as Element).closest("a");
        if (!link) return;
        const href = link.getAttribute("href");
        if (
          href === "/" ||
          href === "/professional" ||
          href === "/p/fixture-studio" ||
          href === "/workspace"
        ) {
          e.preventDefault();
          setSpace(
            href === "/"
              ? "marketplace"
              : href === "/p/fixture-studio"
                ? "profile"
                : "hub",
          );
          history.replaceState(
            null,
            "",
            href === "/"
              ? "/"
              : href === "/p/fixture-studio"
                ? href
                : "/professional/business/analytics",
          );
          window.scrollTo(0, 0);
        }
      }}
    >
      <aside
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 9999,
          padding: "5px 12px",
          font: "12px system-ui",
          background: "#f5e4db",
          color: "#38271f",
        }}
      >
        Design preview · synthetic example data · not a live account or
        acceptance result{" "}
        <button onClick={() => setSpace("hub")}>
          Return to Professional Hub
        </button>
      </aside>
      {space === "hub" ? (
        <div className="pro-app pro-persistent-workspace">
          <header className="pro-header pro-workspace-header">
            <Brand pro inverse />
            <div className="pro-header-account">
              <span className="pro-account-name">Synthetic Studio</span>
              <WorkspaceSwitcher profileHref="/p/fixture-studio" />
            </div>
          </header>
          <WorkspaceNavigation suiteEnabled />
          <AnalyticsView data={data} />
        </div>
      ) : space === "marketplace" ? (
        <>
          <DesktopCustomerHome signedIn displayName="Synthetic Studio" />
          <MobileCustomerHome signedIn />
        </>
      ) : (
        <>
          <PublicHeader signedIn />
          <ProfessionalProfile
            professional={example.professional}
            details={example.details}
            services={example.services}
            specialities={example.specialities}
            hours={example.hours}
            assets={example.assets}
            reviews={[]}
            rating={null}
            reviewCount={0}
            booking={null}
            follow={{ following: false, followerCount: 0, signedIn: false }}
            messageHref={null}
            bookingFeePence={100}
            presentation={{
              profile_style: "signature",
              portfolio_layout: "grid",
              service_style: "cards",
            }}
            example={{
              basePath: "/p/fixture-studio",
              mediaSources: example.mediaSources,
            }}
          />
          <BottomNavigation />
        </>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Demo />);
