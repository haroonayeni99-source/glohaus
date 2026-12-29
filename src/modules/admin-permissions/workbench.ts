import type { SupportRequest } from "@/modules/support/domain";
import type { Decision } from "@/modules/applications/domain";
import type { AdminPermission } from "./policy";
export type AdminApplicationWorkbench = {
  permissions: AdminPermission[];
  requests: SupportRequest[];
  history: Decision[];
};
export function applicationCapability(
  reference: string,
  suspension = false,
): AdminPermission {
  return reference === "Professional application: verification"
    ? suspension
      ? "professionals.suspend"
      : "professionals.approve"
    : "trainers.approve";
}
