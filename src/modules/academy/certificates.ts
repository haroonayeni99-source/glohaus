import { z } from "zod";
export const certificateAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("issue"), booking_id: z.uuid() }).strict(),
  z
    .object({
      action: z.literal("revoke"),
      id: z.uuid(),
      reason: z.string().trim().min(5).max(500),
    })
    .strict(),
]);
export type LearningCertificate = {
  id: string;
  learner_name: string;
  trainer_name: string;
  course_title: string;
  certificate_type: "attendance" | "completion";
  course_ended_at: string;
  issued_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
};
