import { z } from "zod";
const booking_id = z.uuid();
const rating = z.number().int().min(1).max(5);
export const academyReviewAction = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("review"),
      booking_id,
      rating,
      body: z.string().trim().min(3).max(500),
      teaching_rating: rating.nullable(),
      value_rating: rating.nullable(),
    })
    .strict(),
  z
    .object({
      action: z.literal("respondReview"),
      booking_id,
      body: z.string().trim().min(3).max(1000),
    })
    .strict(),
  z
    .object({
      action: z.literal("moderateReview"),
      booking_id,
      status: z.enum(["visible", "hidden"]),
      reason: z.string().trim().min(5).max(500),
    })
    .strict(),
]);
export type LearnerReview = {
  booking_id: string;
  rating: number;
  body: string;
  teaching_rating: number | null;
  value_rating: number | null;
  moderation_status: string;
};
