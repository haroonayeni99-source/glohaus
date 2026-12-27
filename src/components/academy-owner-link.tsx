"use client";
import { AcademyBrowseLink } from "@/components/academy/browse-navigation";
import type { ReactNode } from "react";
/** Compatibility name for existing discovery/menu links; access follows Owner release modes. */
export function AcademyOwnerLink({
  children = "Academy",
}: {
  href?: string;
  children?: ReactNode;
}) {
  return <AcademyBrowseLink>{children}</AcademyBrowseLink>;
}
