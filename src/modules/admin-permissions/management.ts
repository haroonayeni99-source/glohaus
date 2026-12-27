import { z } from "zod";
import { adminPermissions } from "./policy";
export const adminManagementChange = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("invite"),
      email: z.email().max(254),
      permissions: z
        .array(z.enum(adminPermissions))
        .max(adminPermissions.length),
    })
    .strict(),
  z.object({ action: z.literal("revokeInvitation"), id: z.uuid() }).strict(),
  z
    .object({
      action: z.literal("access"),
      id: z.uuid(),
      enabled: z.boolean(),
      permissions: z
        .array(z.enum(adminPermissions))
        .max(adminPermissions.length),
      revision: z.number().int().min(0),
    })
    .strict(),
]);
export type AdminManagementData = {
  admins: {
    user_id: string;
    name: string;
    email: string;
    enabled: boolean;
    permissions: string[];
    revision: number;
  }[];
  invitations: {
    id: string;
    email: string;
    permissions: string[];
    expires_at: string;
    accepted_at: string | null;
    revoked_at: string | null;
  }[];
};
export function adminDelegationReady() {
  return (
    process.env.ADMIN_DELEGATION_ENABLED === "true" &&
    process.env.ADMIN_SESSION_ENFORCEMENT_ENABLED === "true" &&
    process.env.ADMIN_PERMISSION_COVERAGE_VERIFIED === "true"
  );
}
