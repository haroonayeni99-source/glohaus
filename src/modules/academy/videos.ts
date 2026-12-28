import { z } from "zod";
export const academyVideoSubmission = z
  .object({
    trainerId: z.uuid(),
    id: z.uuid(),
    altText: z.string().trim().min(3).max(200),
    identifiablePeople: z.number().int().min(0).max(100),
    consentReferences: z.array(z.string().trim().min(5).max(500)).max(100),
    consentConfirmed: z.literal(true),
    certificateDetailsHidden: z.literal(true),
  })
  .strict()
  .refine((v) => v.identifiablePeople === v.consentReferences.length);
export const academyVideoTypes = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
} as const;
export function academyVideoPath(path: string, mime: string) {
  return (
    Object.hasOwn(academyVideoTypes, mime) &&
    new RegExp(
      `^academy/videos/[0-9a-f-]{36}/[0-9a-f-]{36}\\.${academyVideoTypes[mime as keyof typeof academyVideoTypes]}$`,
    ).test(path)
  );
}
