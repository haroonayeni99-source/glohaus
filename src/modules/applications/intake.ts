import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { AccessError, type Account } from "@/modules/accounts/domain";
import type { SqlClient } from "@/modules/accounts/repository";
import { createSupportRequest } from "@/modules/support/repository";
import { supportInputSchema } from "@/modules/support/domain";
import type { SupportCase } from "@/modules/support/cases";
export const platformApplication = z
  .object({
    kind: z.enum(["professional", "partnership"]),
    name: z.string().trim().min(2).max(100),
    subjects: z.string().trim().min(3).max(250),
    experience: z.string().trim().min(20).max(800),
    qualifications: z.string().trim().max(400),
    portfolio: z.string().trim().min(10).max(350),
    safety: z.string().trim().min(10).max(500),
    documents: z.string().trim().min(10).max(500),
    instructors: z.string().trim().max(350),
    accurate: z.literal(true),
  })
  .strict()
  .refine((v) => v.kind !== "partnership" || v.instructors.length >= 10, {
    message: "Provide the teaching team’s experience and evidence.",
  });
export type ApplicantCase = SupportCase & {
  reference: string;
  information_received_at?: string | null;
  applicationDecision?: {
    decision: string;
    reason: string;
    decided_at: string;
  };
};
export function platformApplicationsReady() {
  return (
    process.env.SIMPLIFIED_PROFESSIONAL_APPLICATIONS_ENABLED === "true" &&
    process.env.ACADEMY_ACCOUNT_LINKING_ENABLED === "true"
  );
}
export async function myApplications(db: SqlClient) {
  return (
    await db.query<{ data: ApplicantCase[] }>(
      "SELECT beauty.my_application_cases() AS data",
    )
  ).rows[0].data;
}
export async function submitPlatformApplication(
  db: SqlClient,
  account: Account,
  input: unknown,
  rateKey: string,
) {
  if (!account.professionalId || !account.roles.includes("professional"))
    throw new AccessError("FORBIDDEN", 403);
  const parsed = platformApplication.safeParse(input);
  if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
  const a = parsed.data;
  const reference =
    a.kind === "professional"
      ? "Professional application: verification"
      : "Academy application: partnership";
  const existing = (await myApplications(db)).find(
    (r) =>
      r.reference === reference &&
      !["declined", "revoked"].includes(
        r.applicationDecision?.decision ?? r.status,
      ),
  );
  if (existing) throw new AccessError("INVALID_REQUEST", 409);
  const hash = createHash("sha256").update(randomBytes(32)).digest("hex");
  const details = supportInputSchema.parse({
    name: a.name,
    email: account.email,
    topic: "Professional account",
    reference,
    message: [
      `Professional profile: ${account.professionalId}`,
      `Subjects: ${a.subjects}`,
      `Relevant experience: ${a.experience}`,
      `Qualifications declared (unverified): ${a.qualifications || "None declared"}`,
      `Portfolio and demonstration references: ${a.portfolio}`,
      `Safety and compliance: ${a.safety}`,
      `Supporting documents and evidence references: ${a.documents}`,
      ...(a.kind === "partnership" ? [`Teaching team: ${a.instructors}`] : []),
      "Applicant confirmed evidence accuracy. Non-payment platform application only: no commission, referral fee or financial agreement accepted. Stripe identity/payment checks and higher-risk controls remain separate.",
    ].join("\n\n"),
  });
  const id = await createSupportRequest(db, details, rateKey, hash);
  await db.query("SELECT beauty.link_my_application($1,$2)", [id, hash]);
  return id;
}
