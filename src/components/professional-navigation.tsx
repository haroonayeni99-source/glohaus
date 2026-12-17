import { PageNavigation } from "./persistent-navigation";
import "./professional-workspace.css";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import { WorkspaceNavigation } from "./professional-business/workspace-navigation";
import { ProfessionalNotificationBell } from "./professional-notification-bell";
import Link from "@/components/branded-link";
import {
  LayoutDashboard,
  Plus,
  ArrowLeftRight,
  ShoppingBag,
  MoreHorizontal,
} from "lucide-react";
import { Brand } from "./brand";
import { AccountControls } from "./account-controls";

export type ProfessionalNavigationItem =
  "dashboard" | "bookings" | "clients" | "wallet" | "more";

export function ProfessionalNavigation({
  displayName,
  professionalId,
  businessSuiteEnabled = false,
}: {
  active: ProfessionalNavigationItem;
  displayName: string;
  professionalId?: string | null;
  businessSuiteEnabled?: boolean;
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
          <Link className="pro-create-post" href="/account">
            <ArrowLeftRight size={15} aria-hidden />
            Customer view
          </Link>
          <Link className="pro-create-post" href="/professional/posts">
            <Plus size={15} aria-hidden />
            Create post
          </Link>
          <span className="pro-account-initial" aria-hidden>
            {displayName.slice(0, 1).toUpperCase()}
          </span>
          <span className="pro-account-name">{displayName}</span>
          <AccountControls />
          <Link
            href="/professional/more"
            className="pro-header-more"
            aria-label="More navigation"
          >
            <MoreHorizontal size={20} aria-hidden />
          </Link>
        </div>
      </header>
      <WorkspaceNavigation suiteEnabled={unified} />
    </PageNavigation>
  );
}
