import { z } from "zod";

export const academyCategories = [
  "Braiding",
  "Hairstyling",
  "Barbering foundations",
  "Nail artistry",
  "Makeup artistry",
  "Beauty business",
  "Content creation",
] as const;
export const trainerTerms =
  "I am 18 or older. I will provide accurate credentials and insurance, maintain a safe venue, teach only the approved syllabus, record attendance honestly and report changes immediately. I will use GLOHAUS for payments, support legitimate refund requests and accept a 25% commission for platform bookings or 15% for verified trainer referrals. Payouts are subject to payment reconciliation and dispute review.";
export const learnerTerms =
  "I am 18 or older. I have checked the course, qualification, venue and dates. I will follow safety instructions and pay through GLOHAUS. If I choose a deposit, the balance is due 24 hours before the course starts. I can request cancellation, a refund or a dispute review. Deposit retention is subject to review and my statutory rights are unaffected.";
export const agreementVersion = "academy-draft-1";
const id = z.string().uuid();
const reason = z.string().trim().min(5).max(500);
const date = z.string().datetime({ offset: true });
const sessions = z
  .array(z.object({ starts_at: date, ends_at: date }).strict())
  .min(1)
  .max(30);
const mediaUrl = z
  .string()
  .trim()
  .url()
  .max(1000)
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  }, "Use an HTTPS media URL");
const amount = z.number().int().min(1).max(99999999);
export const academyAction = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("customise"),
      name: z.string().trim().min(2).max(120),
      description: z.string().trim().max(2000),
      biography: z.string().trim().max(2000),
      profile_image_url: mediaUrl.nullable(),
      cover_image_url: mediaUrl.nullable(),
      portfolio: z
        .array(
          z
            .object({
              type: z.enum(["image", "video"]),
              url: mediaUrl,
              caption: z.string().trim().max(300),
            })
            .strict(),
        )
        .max(20),
    })
    .strict(),
  z
    .object({
      action: z.literal("reschedule"),
      id,
      starts_at: date,
      ends_at: date,
      sessions: sessions.optional(),
      revision: z.number().int().positive(),
      reason,
    })
    .strict(),
  z.object({ action: z.literal("reopenRefund"), id, reason }).strict(),
  z
    .object({
      action: z.literal("caseEvidence"),
      id,
      body: z.string().trim().min(5).max(2000),
    })
    .strict(),
  z
    .object({
      action: z.literal("requestEvidence"),
      id,
      body: z.string().trim().min(5).max(2000),
    })
    .strict(),
  z.object({ action: z.literal("checkIn"), id, code: id }).strict(),
  z.object({ action: z.literal("confirmAttendance"), id }).strict(),
  z
    .object({
      action: z.literal("saveInstructor"),
      biography: z.string().trim().max(2000).optional(),
      id: id.optional(),
      name: z.string().trim().min(2).max(120),
      evidence: reason,
    })
    .strict(),
  z
    .object({
      action: z.literal("verifyInstructor"),
      verified_qualifications: z.string().trim().max(1000).optional(),
      id,
      status: z.enum(["verified", "rejected", "suspended"]),
      verified_until: date.nullable(),
      reason,
      checks: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal("apply"),
      kind: z.enum(["trainer", "partner"]),
      name: z.string().trim().min(2).max(120),
      evidence: reason,
      agreement: z.literal(agreementVersion),
    })
    .strict(),
  z
    .object({
      action: z.literal("verify"),
      verified_qualifications: z.string().trim().max(1000).optional(),
      id,
      status: z.enum(["verified", "rejected", "suspended"]),
      verified_until: date.nullable(),
      reason,
      checks: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal("save"),
      id: id.optional(),
      title: z.string().trim().min(3).max(120),
      description: z.string().trim().min(10).max(2000),
      category: z.enum(academyCategories),
      qualification: z.enum(["attendance", "completion", "none", "accredited"]),
      accreditation: z.string().trim().max(300).nullable(),
      starts_at: date,
      ends_at: date,
      sessions: sessions.optional(),
      venue: z.string().trim().min(3).max(250),
      level: z
        .enum(["Beginner", "Intermediate", "Advanced", "All levels"])
        .optional(),
      format: z.enum(["in_person", "online", "blended"]).optional(),
      learning_outcomes: z.string().trim().max(2000).optional(),
      requirements: z.string().trim().max(1000).optional(),
      cancellation_terms: z.string().trim().max(1500).optional(),
      instructor_id: id.nullable().optional(),
      image_url: mediaUrl.nullable().optional(),
      demonstration_url: mediaUrl.nullable().optional(),
      capacity: z.number().int().min(1).max(500),
      price_pence: amount,
      deposit_pence: amount.nullable(),
    })
    .strict(),
  z
    .object({
      action: z.literal("publish"),
      id,
      reason,
      checks: z.literal(true),
      revision: z.number().int().positive(),
    })
    .strict(),
  z.object({ action: z.literal("cancelCourse"), id, reason }).strict(),
  z
    .object({
      action: z.literal("book"),
      id,
      payment_option: z.enum(["full", "klarna", "deposit"]),
      share_code: id.optional(),
      agreement: z.literal(agreementVersion),
    })
    .strict(),
  z.object({ action: z.literal("cancel"), id, reason }).strict(),
  z
    .object({
      action: z.literal("attendance"),
      id,
      attendance: z.enum(["attended", "absent"]),
      evidence: reason.optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("review"),
      id,
      rating: z.number().int().min(1).max(5),
      body: z.string().trim().min(3).max(500),
    })
    .strict(),
  z
    .object({
      action: z.literal("case"),
      id,
      kind: z.enum(["refund", "dispute"]),
      reason,
    })
    .strict(),
  z
    .object({
      action: z.literal("resolve"),
      id,
      status: z.enum(["approved", "rejected", "resolved"]),
      refund_pence: amount.optional(),
      reason,
    })
    .strict(),
]);
