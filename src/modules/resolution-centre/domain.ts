import { z } from "zod";
export const resolutionQuery = z
  .object({
    owner: z.enum(["0", "1"]).optional(),
    before: z.string().datetime({ offset: true }).optional(),
    key: z.string().max(120).optional(),
    caseKey: z
      .string()
      .regex(
        /^(service-refund|service-appeal|service-dispute|product-refund|academy-case):[0-9a-f-]{36}$/i,
      )
      .optional(),
  })
  .strict()
  .refine((v) => !!v.before === !!v.key && !(v.caseKey && v.before));
export type ResolutionCase = {
  key: string;
  id: string;
  source: "service" | "product" | "academy";
  source_id: string;
  kind: string;
  title: string;
  status: string;
  reason: string;
  amount_pence: number | null;
  updated_at: string;
  href: string;
};
export type ResolutionPage = { cases: ResolutionCase[]; hasMore: boolean };

export const resolutionMessage = z
  .object({
    caseKey: z
      .string()
      .regex(
        /^(service-refund|service-appeal|service-dispute|product-refund|academy-case):[0-9a-f-]{36}$/i,
      ),
    body: z.string().trim().min(5).max(2000),
    requestEvidence: z.boolean(),
  })
  .strict();
export type ResolutionMessages = {
  messages: {
    id: string;
    kind: string;
    body: string;
    created_at: string;
    actor_kind: string;
  }[];
  canSubmit: boolean;
  canRequest: boolean;
};
