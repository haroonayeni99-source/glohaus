"use client";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { NavigationContent } from "./persistent-navigation";
import { PublicNavigationOwner } from "./public-navigation-context";
import { GlohausHeader } from "./glohaus-header";
import { BottomNavigation } from "./bottom-navigation";
export function CommunicationShell({
  children,
  professionalNavigation,
  canUseProfessional,
  messages,
  professionalMode,
  customerActive,
}: {
  children: ReactNode;
  professionalNavigation: ReactNode;
  canUseProfessional: boolean;
  messages: boolean;
  professionalMode?: boolean;
  customerActive?: "bookings" | "messages";
}) {
  const params = useSearchParams();
  const professional =
    canUseProfessional &&
    (professionalMode ?? params.get("view") === "professional");
  return professional ? (
    <div className="pro-app pro-persistent-workspace">
      {professionalNavigation}
      <NavigationContent>{children}</NavigationContent>
    </div>
  ) : (
    <>
      <GlohausHeader layoutOwned />
      <BottomNavigation
        layoutOwned
        active={customerActive ?? (messages ? "messages" : undefined)}
      />
      <PublicNavigationOwner.Provider value={true}>
        {children}
      </PublicNavigationOwner.Provider>
    </>
  );
}
