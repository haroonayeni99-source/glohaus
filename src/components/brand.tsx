"use client";

import Link from "@/components/branded-link";
import { AppIcon } from "./app-icon";
import { Crown } from "lucide-react";
import { useProfessionalAccount } from "./auth-session";
export function Brand({
  inverse = false,
  pro = false,
  showIcon = false,
}: {
  inverse?: boolean;
  pro?: boolean;
  showIcon?: boolean;
}) {
  const professionalAccount = useProfessionalAccount();
  return (
    <Link
      href="/"
      className={`brand${inverse ? " inverse" : ""}${showIcon ? " brand-with-icon" : ""}`}
      aria-label={pro ? "GLOHAUS PRO home" : "GLOHAUS home"}
    >
      {showIcon && <AppIcon />}
      {professionalAccount && <Crown className="brand-crown" size={18} strokeWidth={2.2} aria-hidden="true" />}
      <span>GLOHAUS</span>{pro && <span className="brand-pro"> PRO</span>}
    </Link>
  );
}
