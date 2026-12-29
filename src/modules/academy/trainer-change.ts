import { z } from "zod";
import { academyCategories, agreementVersion } from "./contract";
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
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  }, "Use an HTTPS media URL");
const amount = z.number().int().min(1).max(99999999);

// This is an allowlist, not a generic proxy for the Owner or payment API.
export const trainerChange = z
  .discriminatedUnion("action", [
    z
      .object({
        action: z.literal("publishCourse"),
        id,
        revision: z.number().int().positive(),
      })
      .strict(),
    z
      .object({
        action: z.literal("apply"),
        kind: z.enum(["trainer", "partner"]),
        name: z.string().trim().min(2).max(120),
        evidence: reason,
        agreement: z.literal(agreementVersion),
        accepted: z.literal(true),
      })
      .strict(),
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
        action: z.literal("saveInstructor"),
        biography: z.string().trim().max(2000).optional(),
        id: id.optional(),
        name: z.string().trim().min(2).max(120),
        evidence: reason,
      })
      .strict(),
    z
      .object({
        action: z.literal("save"),
        id: id.optional(),
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().min(10).max(2000),
        category: z.enum(academyCategories),
        qualification: z.enum([
          "attendance",
          "completion",
          "none",
          "accredited",
        ]),
        accreditation: z.string().trim().max(300).nullable(),
        starts_at: date,
        ends_at: date,
        sessions,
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
  ])
  .superRefine((v, ctx) => {
    if (v.action !== "save") return;
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      v.qualification === "accredited"
        ? (v.accreditation?.length ?? 0) < 5
        : !!v.accreditation
    )
      issue("Check the accreditation reference.");
    if (v.deposit_pence !== null && v.deposit_pence >= v.price_pence)
      issue("The deposit must be less than the full price.");
    if (
      !v.sessions.length ||
      v.sessions[0].starts_at !== v.starts_at ||
      v.sessions.at(-1)?.ends_at !== v.ends_at
    )
      issue("The course dates must match the sessions.");
    let previous = Date.now();
    for (const session of v.sessions) {
      const start = Date.parse(session.starts_at),
        end = Date.parse(session.ends_at);
      if (start < previous || end <= start)
        issue("Sessions must be in the future, in order and not overlap.");
      previous = end;
    }
  });
export type TrainerChange = z.infer<typeof trainerChange>;
