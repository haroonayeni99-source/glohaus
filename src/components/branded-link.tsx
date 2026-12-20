"use client";
import { useReleaseLink } from "./release-navigation";
import Link, { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import type { ComponentProps } from "react";
function PendingLine() {
  const { pending } = useLinkStatus();
  return pending && typeof document !== "undefined"
    ? createPortal(
        <span
          className="gh-navigation-flow"
          role="status"
          aria-label="Loading page"
        />,
        document.body,
      )
    : null;
}
export default function BrandedLink({
  children,
  ...props
}: ComponentProps<typeof Link>) {
  const decision = useReleaseLink(
    typeof props.href === "string" ? props.href : (props.href.pathname ?? ""),
  );
  if (decision && !decision.visible) return null;
  if (decision)
    return (
      <span className={props.className} aria-disabled="true">
        {children} ·{" "}
        {decision.reason === "coming_soon"
          ? "Coming soon"
          : "Temporarily unavailable"}
      </span>
    );
  return (
    <Link {...props}>
      {children}
      <PendingLine />
    </Link>
  );
}
