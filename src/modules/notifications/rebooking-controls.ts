import { z } from "zod";
import { AccessError } from "@/modules/accounts/domain";
export function requireRebookingControls() {
  if (process.env.REBOOKING_CONTROLS_ENABLED !== "true")
    throw new AccessError("UNAVAILABLE", 404);
}
export const ownerReminderChange = z
  .object({
    enabled: z.boolean(),
    dailyCap: z.number().int().min(0).max(500),
    monthlyCap: z.number().int().min(0).max(5000),
    reason: z
      .string()
      .trim()
      .min(10)
      .max(500)
      .refine((value) => value.split(/\s+/).length >= 3),
  })
  .strict();
export const professionalReminderChange = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("settings"),
      paused: z.boolean(),
      minimumDays: z.number().int().min(14).max(180),
    })
    .strict(),
  z
    .object({
      action: z.literal("service"),
      id: z.uuid(),
      minimumDays: z.number().int().min(14).max(180).nullable(),
    })
    .strict(),
]);
export type ReminderControls = {
  enabled?: boolean;
  daily_cap?: number;
  monthly_cap?: number;
  paused?: boolean;
  minimum_days?: number;
  services?: { id: string; name: string; minimum_days: number | null }[];
};
