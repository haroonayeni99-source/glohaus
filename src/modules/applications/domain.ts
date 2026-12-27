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
    reason: z.string().trim().max(1000).default(""),
    revision: z.number().int().min(0),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.decision === "awaiting_information" && v.reason.length < 5)
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Describe the information the applicant needs to supply.",
      });
  })
  .transform((v) => ({ ...v, reason: v.reason || "Owner decision recorded" }));
export type Decision = {
  application_id: string;
  decision: (typeof decisions)[number];
  reason: string;
  reviewer: string;
  decided_at: string;
  revision: number;
};
export function isApplication(r: SupportRequest) {
  return /^(Academy application: (independent trainer|training organisation|partnership)|Professional application: verification)$/.test(
    r.reference,
  );
}
export function applicationStatus(r: SupportRequest, d?: Decision) {
  if (
    d?.decision === "awaiting_information" &&
    r.information_received_at &&
    Date.parse(r.information_received_at) > Date.parse(d.decided_at)
  )
    return "pending";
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
