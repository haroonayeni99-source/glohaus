"use client";
import { createContext, useContext, type ReactNode } from "react";
const NavigationOwner = createContext(false);
/** Layout-owned navigation survives Suspense; page copies remain standalone-compatible. */
export function NavigationContent({ children }: { children: ReactNode }) {
  return (
    <NavigationOwner.Provider value={true}>{children}</NavigationOwner.Provider>
  );
}
export function PageNavigation({ children }: { children: ReactNode }) {
  return useContext(NavigationOwner) ? null : children;
}
