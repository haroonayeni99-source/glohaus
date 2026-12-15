import { z } from "zod";
export const trustSettingsSchema = z
  .object({
    enabled: z.boolean(),
    minimumCompleted: z.number().int().min(1).max(100),
    maximumPricePence: z.number().int().min(1).max(1000000),
  })
  .strict();
export const trustedClientSchema = z
  .object({
    customerId: z.uuid(),
    enabled: z.boolean(),
    validDays: z.union([
      z.literal(30),
      z.literal(90),
      z.literal(180),
      z.literal(365),
    ]),
  })
  .strict();
export const recordedPaymentSchema = z
  .object({
    id: z.uuid(),
    bookingId: z.uuid(),
    amountPence: z.number().int().min(1).max(100000000),
    method: z.enum(["cash", "bank_transfer", "external_card", "other"]),
    receivedOn: z.iso.date(),
    note: z.string().trim().max(300),
    applyToBalance: z.boolean().default(true),
    receivedConfirmed: z.literal(true),
  })
  .strict();

export const externalReceiptSchema = recordedPaymentSchema
  .omit({ bookingId: true, applyToBalance: true })
  .extend({
    description: z.string().trim().min(1).max(120),
    contactId: z.uuid().nullable().optional(),
  })
  .strict();
