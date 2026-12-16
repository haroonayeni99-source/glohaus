"use client";
import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
function PendingLine() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span
      className="gh-navigation-flow"
      role="status"
      aria-label="Loading page"
    />
  ) : null;
}
export default function BrandedLink({
  children,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <PendingLine />
    </Link>
  );
}
