import { z } from "zod";
export const photoSubmission = z
  .object({
    courseId: z.uuid().optional(),
    trainerId: z.uuid().optional(),
    destination: z
      .enum(["course", "profile", "cover", "portfolio"])
      .default("course"),
    kind: z.enum(["class", "demonstration", "certificate"]),
    altText: z.string().trim().min(3).max(200),
    identifiablePeople: z.number().int().min(0).max(100),
    consentReferences: z.array(z.string().trim().min(5).max(500)).max(100),
    consentConfirmed: z.literal(true),
    certificateDetailsHidden: z.boolean(),
    base64: z
      .string()
      .min(4)
      .max(4194304)
      .regex(/^[A-Za-z0-9+/]*={0,2}$/),
  })
  .strict()
  .refine(
    (v) =>
      v.destination === "course"
        ? !!v.courseId && !v.trainerId
        : !!v.trainerId && !v.courseId,
    "Choose the matching course or trainer scope",
  )
  .refine(
    (v) => v.identifiablePeople === v.consentReferences.length,
    "Provide a permission reference for every identifiable person",
  )
  .refine(
    (v) => v.kind !== "certificate" || v.certificateDetailsHidden,
    "Hide all personal certificate details",
  );
export const photoDecision = z
  .object({
    action: z.enum(["approve", "reject", "withdraw"]),
    id: z.uuid(),
    reason: z.string().trim().min(5).max(500),
    checks: z.boolean().optional(),
  })
  .strict();
