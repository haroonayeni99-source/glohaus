"use client";
import { createContext, useContext, type ReactNode } from "react";
import Link from "@/components/branded-link";
import type { ReleaseDecision } from "@/modules/release-control/policy";
const Context = createContext<ReleaseDecision>({
  visible: false,
  available: false,
  reason: "loading",
});
export const AcademyBrowseNavigation = Context.Provider;
// The exported context remains internal to the navigation helper.

export function AcademyBrowseLink({
  current = false,
  children = "Academy",
}: {
  current?: boolean;
  children?: ReactNode;
}) {
  const access = useContext(Context);
  if (!access.visible) return null;
  if (!access.available)
    return (
      <span aria-disabled="true">
        {children} ·{" "}
        {access.reason === "coming_soon" ? "Coming soon" : "Paused"}
      </span>
    );
  return (
    <Link prefetch={false} href="/academy" aria-current={current ? "page" : undefined}>
      {children}
    </Link>
  );
}
