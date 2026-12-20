"use client";

import Link from "@/components/branded-link";
import { useOwnerAccount } from "@/components/auth-session";
import type { ReactNode } from "react";

export function AcademyOwnerLink({ href = "/academy", children = "Academy" }: {
  href?: string;
  children?: ReactNode;
}) {
  if (!useOwnerAccount()) return null;
  return <Link href={href} prefetch={false}>{children}</Link>;
}
