import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { AccessError, type Account } from "@/modules/accounts/domain";
import type { SqlClient } from "@/modules/accounts/repository";
import { createSupportRequest } from "@/modules/support/repository";
import { supportInputSchema } from "@/modules/support/domain";

export const applicationSchema = z
  .object({
    kind: z.enum(["trainer", "organisation"]),
    name: z.string().trim().min(2).max(100),
    subjects: z.string().trim().min(3).max(250),
    experience: z.string().trim().min(20).max(800),
    qualifications: z.string().trim().max(400).default(""),
    portfolio: z.string().trim().max(350).default(""),
    outline: z.string().trim().max(350).default(""),
    approach: z.string().trim().max(350).default(""),
    safety: z.string().trim().max(350).default(""),
    instructors: z.string().trim().max(450),
  })
  .strict()
  .refine((v) =>
    v.kind === "organisation" ? v.instructors.length >= 5 : !v.instructors,
  );

export const applicationStates = {
  pending: "Under review",
  approved: "Approved",
  declined: "Declined",
  suspended: "Approval suspended",
  revoked: "Approval revoked",
  awaiting_information: "More information requested",
  open: "Application received",
  under_review: "Under review",
  awaiting_customer: "More information requested",
  escalated: "Further review",
  appealed: "Appeal received",
  resolved: "Review closed",
};
export type Intake = {
  id: string;
  status: keyof typeof applicationStates;
  reply?: string;
};
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
// The private receipt has no authority outside the original signed-in account.
// Store neither a raw support token nor personal application text on the device.
export const receiptName = (id: string) =>
  "gh-trainer-" + digest(id).slice(0, 24);
const receiptHash = (id: string, nonce: string) =>
  digest("academy-application:v1:" + id + ":" + nonce);

export function requireProfessional(a: Account) {
  if (!a.professionalId || !a.roles.includes("professional"))
    throw new AccessError("FORBIDDEN", 403);
}
export async function submitIntake(
  db: SqlClient,
  account: Account,
  input: unknown,
  rateKey: string,
) {
  requireProfessional(account);
  const parsed = applicationSchema.safeParse(input);
  if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
  const a = parsed.data;
  const request = supportInputSchema.safeParse({
    name: a.name,
    email: account.email,
    topic: "Professional account",
    reference:
      "Academy application: " +
      (a.kind === "trainer" ? "independent trainer" : "training organisation"),
    message: [
      "Professional profile: " + account.professionalId,
      "Subjects: " + a.subjects,
      "Training experience: " + a.experience,
      "Qualification and certificate claims (unverified): " +
        (a.qualifications || "None declared"),
      "Portfolio or demonstration references: " +
        (a.portfolio || "Request during review"),
      "Course outline: " + (a.outline || "Request during review"),
      "Teaching approach: " + (a.approach || "Request during review"),
      "Safety arrangements: " + (a.safety || "Request during review"),
      "Review identity privately. Do not treat platform approval as accreditation. Verify course recognition independently. Existing category restrictions apply.",
      ...(a.kind === "organisation" ? ["Teaching team: " + a.instructors] : []),
    ].join("\n\n"),
  });
  if (!request.success) throw new AccessError("INVALID_REQUEST", 400);
  const nonce = randomBytes(32).toString("hex");
  const id = await createSupportRequest(
    db,
    request.data,
    rateKey,
    receiptHash(account.id, nonce),
  );
  if (!z.uuid().safeParse(id).success)
    throw new AccessError("UNAVAILABLE", 503);
  if (process.env.ACADEMY_ACCOUNT_LINKING_ENABLED === "true") {
    await db.query("SELECT beauty.link_my_application($1::uuid,$2)", [
      id,
      receiptHash(account.id, nonce),
    ]);
  }
  return { id, receipt: id + "." + nonce };
}
export async function readIntake(
  db: SqlClient,
  account: Account,
  receipt?: string,
): Promise<Intake | null> {
  requireProfessional(account);
  if (!receipt) {
    if (process.env.ACADEMY_ACCOUNT_LINKING_ENABLED !== "true") return null;
    const found = (
      await db.query<{
        item: {
          id: string;
          status: string;
          applicationDecision?: { decision: string; current_state?: string };
          events: {
            public: boolean;
            fromStaff: boolean;
            body: string;
            created_at: string;
          }[];
        } | null;
      }>("SELECT beauty.my_application_case() AS item")
    ).rows[0]?.item;
    if (!found) return null;
    const status =
      found.applicationDecision?.current_state ??
      found.applicationDecision?.decision ??
      found.status;
    if (!Object.hasOwn(applicationStates, status))
      throw new AccessError("UNAVAILABLE", 503);
    return {
      id: found.id,
      status: status as Intake["status"],
      reply: found.events
        .filter((e) => e.public && e.fromStaff)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.body,
    };
  }
  const [id, nonce, extra] = receipt.split(".");
  if (
    !z.uuid().safeParse(id).success ||
    !/^[0-9a-f]{64}$/.test(nonce ?? "") ||
    extra !== undefined
  )
    throw new AccessError("FORBIDDEN", 403);
  // Never use a staff read and only return the latest public reply to the applicant.
  const row = (
    await db.query<{ status: string; reply: string | null }>(
      `WITH ticket AS MATERIALIZED (SELECT beauty.support_case($1::uuid,$2,false) AS item)
 SELECT coalesce(item->'applicationDecision'->>'current_state',item->'applicationDecision'->>'decision',item->>'status') AS status,
 (SELECT e->>'body' FROM jsonb_array_elements(item->'events') e
 WHERE e->>'public'='true' AND e->>'fromStaff'='true' AND length(trim(e->>'body'))>0
 ORDER BY e->>'created_at' DESC LIMIT 1) AS reply FROM ticket`,
      [id, receiptHash(account.id, nonce)],
    )
  ).rows[0];
  if (!row || !Object.hasOwn(applicationStates, row.status))
    throw new AccessError("UNAVAILABLE", 503);
  if (process.env.ACADEMY_ACCOUNT_LINKING_ENABLED === "true")
    await db.query("SELECT beauty.link_my_application($1::uuid,$2)", [
      id,
      receiptHash(account.id, nonce),
    ]);
  return {
    id,
    status: row.status as Intake["status"],
    reply: row.reply ?? undefined,
  };
}
export async function replyToReview(
  db: SqlClient,
  account: Account,
  receipt: string | undefined,
  body: string,
) {
  requireProfessional(account);
  const application = await readIntake(db, account, receipt);
  if (
    !application ||
    ["resolved", "declined", "revoked"].includes(application.status)
  )
    throw new AccessError("FORBIDDEN", 403);
  if (process.env.ACADEMY_ACCOUNT_LINKING_ENABLED === "true") {
    await db.query("SELECT beauty.reply_my_application($1::uuid,$2)", [
      application.id,
      body,
    ]);
    return;
  }
  if (!receipt) throw new AccessError("FORBIDDEN", 403);
  const nonce = receipt.split(".")[1];
  await db.query("SELECT beauty.reply_support_case($1::uuid,$2,$3,false)", [
    application.id,
    receiptHash(account.id, nonce),
    body,
  ]);
}
