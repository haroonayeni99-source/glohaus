"use client";
import { createContext, useContext } from "react";
import { acquisitionFeatures } from "@/modules/release-control/routes";
import type { ReleaseDecision } from "@/modules/release-control/policy";
const ReleaseContext = createContext<Record<string, ReleaseDecision>>({});
export const ReleaseNavigation = ReleaseContext.Provider;
export function useReleaseLink(path: string) {
  const access = useContext(ReleaseContext);
  if (!path.startsWith("/")) return;
  const checks = acquisitionFeatures(path).map((key) => access[key]);
  return (
    checks.find((check) => check && !check.visible) ??
    checks.find((check) => check && !check.available)
  );
}

export function useReleaseDecision(path: string) {
  const access = useContext(ReleaseContext);
  const checks = acquisitionFeatures(path).map((key) => access[key]);
  return (
    checks.find((check) => check && !check.visible) ??
    checks.find((check) => check && !check.available) ??
    checks[0]
  );
}
