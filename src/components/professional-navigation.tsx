import { AcademyOwnerLink } from "@/components/academy-owner-link";
import { PageNavigation } from "./persistent-navigation";
import "./professional-workspace.css";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { WorkspaceNavigation } from "./professional-business/workspace-navigation";
import { ProfessionalNotificationBell } from "./professional-notification-bell";
import Link from "@/components/branded-link";
import { LayoutDashboard, Plus, ShoppingBag } from "lucide-react";
import { Brand } from "./brand";
import { WorkspaceSwitcher } from "./professional-analytics/workspace-switcher";
import type { ReactNode } from "react";
import { AccountControls } from "./account-controls";

export type ProfessionalNavigationItem =
  "dashboard" | "bookings" | "clients" | "wallet" | "more";

export function ProfessionalNavigation({
  displayName,
  professionalId,
  businessSuiteEnabled = false,
  workspaceSwitcher,
  ownerAnalyticsPreview = false,
}: {
  active: ProfessionalNavigationItem;
  displayName: string;
  professionalId?: string | null;
  businessSuiteEnabled?: boolean;
  workspaceSwitcher?: ReactNode;
  ownerAnalyticsPreview?: boolean;
}) {
  const unified =
    businessSuiteEnabled || businessSuiteReady(professionalId || undefined);
  return (
    <PageNavigation>
      <header className="pro-header pro-workspace-header">
        <div className="pro-header-brand">
          <Brand pro inverse />
        </div>
        <div className="pro-header-account">
          <nav
            className="pro-header-shortcuts"
            aria-label="Professional shortcuts"
          >
            {process.env.RESOLUTION_CENTRE_ENABLED === "true" && <Link href="/resolution-centre">Resolution Centre</Link>}
            <AcademyOwnerLink href="/academy/train">Academy training</AcademyOwnerLink>
            <Link href="/professional/performance">
              <LayoutDashboard size={14} aria-hidden />
              Business Hub
            </Link>
            <Link href="/professional/seller-hub">
              <ShoppingBag size={14} aria-hidden />
              Seller Hub
            </Link>
          </nav>
          <ProfessionalNotificationBell />
          <Link className="pro-create-post" href="/professional/posts">
            <Plus size={15} aria-hidden />
            Create post
          </Link>
          <span className="pro-account-initial" aria-hidden>
            {displayName.slice(0, 1).toUpperCase()}
          </span>
          <span className="pro-account-name">{displayName}</span>
          <AccountControls />
          {workspaceSwitcher ?? <WorkspaceSwitcher />}
        </div>
      </header>
      <WorkspaceNavigation
        suiteEnabled={unified}
        ownerPreview={ownerAnalyticsPreview}
      />
    </PageNavigation>
  );
}
