"use client";
import { type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { GlohausHeader } from "./glohaus-header";
import { BottomNavigation } from "./bottom-navigation";
import { PublicNavigationOwner } from "./public-navigation-context";
const sharedRoots = new Set([
  "cart",
  "install",
  "explore",
  "about",
  "p",
  "profile-examples",
  "how-it-works",
  "feature-votes",
  "preferences",
  "professional-preview",
  "shop",
  "wallet",
  "account",
  "customer-preview",
  "contact",
  "privacy",
  "terms",
  "faq",
  "professional-terms",
  "cancellation-policy",
  "refund-policy",
]);
/** Public/customer chrome lives outside the route Suspense boundary. No account data is cached. */
export function SiteNavigationShell({ children }: { children: ReactNode }) {
  const path = usePathname() || "/";
  const root = path.split("/")[1];
  const owns = sharedRoots.has(root);
  const active =
    root === "account"
      ? path.includes("/bookings")
        ? "bookings"
        : "profile"
      : root === "shop"
        ? "shop"
        : undefined;
  return (
    <>
      {owns && (
        <>
          <GlohausHeader
            layoutOwned
            professional={root === "professional-preview"}
          />
          <BottomNavigation layoutOwned active={active} />
        </>
      )}
      <PublicNavigationOwner.Provider value={owns}>
        {children}
      </PublicNavigationOwner.Provider>
    </>
  );
}
