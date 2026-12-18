import { z } from "zod";
import { policyVersion } from "./identity";
export function legalAcceptanceEnabled() {
  // Off until business address, final contract review, migration and release acceptance.
  return process.env.LEGAL_ACCEPTANCE_ENABLED === "true";
}
export const legalAcceptanceSchema = z
  .object({
    document: z.enum(["terms", "professional-terms", "data-processing"]),
    version: z.literal(policyVersion),
    accepted: z.literal(true),
    adultConfirmed: z.boolean().optional(),
  })
  .strict()
  .refine(
    (x) => x.document !== "professional-terms" || x.adultConfirmed === true,
  );
