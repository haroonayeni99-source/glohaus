import type { ReactNode } from "react";
import type { Account } from "@/modules/accounts/domain";
import { CalendarDays } from "lucide-react";
export function OwnerWorkspaceHeader({
  account,
  search,
}: {
  account: Account;
  search: ReactNode;
}) {
  const isOwner = account.roles.includes("owner");
  return (
    <header className="owner-topbar">
      <div>
        <h1>GLOHAUS {isOwner ? "Owner" : "Admin"} Control Centre</h1>
        <p>
          Find an account, review what needs attention or choose a tool below.
        </p>
      </div>
      <div className="owner-topbar-actions">
        {search}
        <div className="owner-date-chip">
          <CalendarDays size={16} aria-hidden />
          <span>
            {new Intl.DateTimeFormat("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "Europe/London",
            }).format(new Date())}
            <small>{isOwner ? "Owner" : "Admin"} workspace</small>
          </span>
        </div>
        <div className="owner-profile-chip">
          <span>{account.displayName.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{account.displayName}</strong>
            <small>{isOwner ? "Owner" : "Admin"} · GLOHAUS</small>
          </div>
        </div>
      </div>
    </header>
  );
}
