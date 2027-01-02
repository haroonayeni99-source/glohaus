"use client";
import { createContext, useContext, type ReactNode } from "react";
import Link from "@/components/branded-link";
import { GraduationCap } from "lucide-react";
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
  iconSize = 16,
}: {
  current?: boolean;
  children?: ReactNode;
  iconSize?: number;
}) {
  const access = useContext(Context);
  if (!access.visible) return null;
  if (!access.available)
    return (
      <span aria-disabled="true">
        <GraduationCap size={iconSize} aria-hidden />
        {children} ·{" "}
        {access.reason === "coming_soon" ? "Coming soon" : "Paused"}
      </span>
    );
  return (
    <Link prefetch={false} href="/academy" aria-current={current ? "page" : undefined}>
      <GraduationCap size={iconSize} aria-hidden />
      {children}
    </Link>
  );
}
