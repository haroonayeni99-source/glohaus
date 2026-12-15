"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function LegacyHomeAnchor() {
  const router = useRouter();
  useEffect(() => {
    if (location.hash === "#referrals")
      router.replace("/professional/referrals");
  }, [router]);
  return null;
}

export function LegacyBusinessAnchor() {
  const router = useRouter();
  useEffect(() => {
    const routes: Record<string, string> = {
      "#share": "sharing",
      "#protection": "protection",
      "#waiting": "waiting",
      "#analytics": "analytics",
    };
    if (routes[location.hash])
      router.replace("/professional/business/" + routes[location.hash]);
  }, [router]);
  return null;
}
