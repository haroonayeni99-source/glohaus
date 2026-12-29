import { z } from "zod";
export const recognitionAction = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("submitRecognition"),
      course_id: z.uuid(),
      evidence: z.string().trim().min(10).max(2000),
    })
    .strict(),
  z
    .object({
      action: z.literal("decideRecognition"),
      course_id: z.uuid(),
      revision: z.number().int().positive(),
      status: z.enum([
        "verified",
        "declined",
        "awaiting_information",
        "revoked",
      ]),
      reason: z.string().trim().min(5).max(500),
      expires_at: z.string().datetime({ offset: true }).nullable(),
    })
    .strict(),
]);
export type CourseRecognition = {
  course_id: string;
  title: string;
  claim: string;
  evidence: string;
  status: string;
  revision: number;
  current: boolean;
  reason: string | null;
  submitted_at: string;
  decided_at: string | null;
  expires_at: string | null;
};
