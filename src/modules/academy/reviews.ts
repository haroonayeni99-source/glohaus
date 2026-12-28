import { z } from "zod";
const booking_id = z.uuid();
const rating = z.number().int().min(1).max(5);
export const academyReviewAction = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("reportReview"),
      review_id: z.uuid(),
      reason: z.string().trim().min(20).max(1000),
    })
    .strict(),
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
  public_id?: string;
  booking_id: string;
  rating: number;
  body: string;
  teaching_rating: number | null;
  value_rating: number | null;
  moderation_status: string;
};

export type TrainerReview = {
  booking_id: string;
  title: string;
  rating: number;
  body: string;
  response_body: string | null;
  moderation_status: string;
};
/** Optional scores use their own denominators; absence is never a zero score. */
export function reviewSummary(
  reviews: {
    rating: number;
    teaching_rating?: number | null;
    value_rating?: number | null;
  }[],
) {
  const metric = (values: (number | null | undefined)[]) => {
    const valid = values.filter(
      (v): v is number =>
        typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5,
    );
    return {
      count: valid.length,
      average: valid.length
        ? valid.reduce((a, b) => a + b, 0) / valid.length
        : null,
    };
  };
  return {
    overall: metric(reviews.map((r) => r.rating)),
    teaching: metric(reviews.map((r) => r.teaching_rating)),
    value: metric(reviews.map((r) => r.value_rating)),
  };
}
