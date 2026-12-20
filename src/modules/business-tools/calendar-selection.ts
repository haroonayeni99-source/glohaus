import { z } from "zod";
import { AccessError } from "@/modules/accounts/domain";

// Bound work per connection. The fixed calendar is always checked too.
const calendarId = z
  .string()
  .min(1)
  .max(1024)
  .refine((id) => id !== "." && id !== "..");
export const selectionInput = z
  .object({
    id: z.uuid(),
    calendarId,
    availabilityIds: z.array(calendarId).max(4).optional(),
  })
  .strict();

export function validateSelection<
  T extends { id: string; availabilityOnly?: boolean },
>(choices: readonly T[], target: string, extras: readonly string[]): T {
  const selected = choices.find((choice) => choice.id === target);
  if (
    !selected ||
    selected.availabilityOnly ||
    new Set([target, ...extras]).size !== extras.length + 1 ||
    extras.some((id) => !choices.some((choice) => choice.id === id))
  ) {
    throw new AccessError("INVALID_REQUEST", 400);
  }
  return selected;
}
