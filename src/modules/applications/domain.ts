import { z } from "zod";
import type { SupportRequest } from "@/modules/support/domain";
export const decisions = [
  "approved",
  "declined",
  "awaiting_information",
  "suspended",
  "revoked",
] as const;
export const decisionInput = z
  .object({
    id: z.uuid(),
    decision: z.enum(decisions),
    reason: z.string().trim().min(5).max(1000),
    revision: z.number().int().min(0),
  })
  .strict();
export type Decision = {
  application_id: string;
  decision: (typeof decisions)[number];
  reason: string;
  reviewer: string;
  decided_at: string;
  revision: number;
};
export function isApplication(r: SupportRequest) {
  return /^Academy application: (independent trainer|training organisation)$/.test(
    r.reference,
  );
}
export function applicationStatus(r: SupportRequest, d?: Decision) {
  return (
    d?.decision ??
    (r.status === "awaiting_customer" ? "awaiting_information" : "pending")
  );
}
export function matchesApplication(r: SupportRequest, query: string) {
  return [r.id, r.name, r.email, r.reference].some((v) =>
    v.toLowerCase().includes(query.trim().toLowerCase()),
  );
}
