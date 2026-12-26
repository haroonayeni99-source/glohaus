"use client";

import Link from "@/components/branded-link";
import OwnerRouteLink from "next/link";
import { useReleaseDecision } from "./release-navigation";
import { useOwnerAccount } from "@/components/auth-session";
import type { ReactNode } from "react";

export function AcademyOwnerLink({
  href = "/academy",
  children = "Academy",
  current = false,
}: {
  href?: string;
  children?: ReactNode;
  current?: boolean;
}) {
  const owner = useOwnerAccount();
  const release = useReleaseDecision(href);
  // No snapshot means rollout has not established public availability.
  if (!owner && (!release || !release.visible)) return null;
  if (owner)
    return (
      <OwnerRouteLink
        href={href}
        prefetch={false}
        aria-current={current ? "page" : undefined}
      >
        {children}
      </OwnerRouteLink>
    );
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </Link>
  );
}
