import type { Overview, Course } from "@/components/academy/trainer-forms";
import type { SqlClient } from "@/modules/accounts/repository";
import { AccessError, type Account } from "@/modules/accounts/domain";
import {
  releaseDecision,
  releaseModes,
  type ReleaseMode,
} from "@/modules/release-control/policy";
import { agreementVersion } from "./contract";
import { requireProfessional } from "./trainer-intake";
import { trainerChange } from "./trainer-change";

export const managementReady = () =>
  process.env.ACADEMY_COURSE_MANAGEMENT_ENABLED === "true" &&
  process.env.OWNER_RELEASE_CONTROLS_ENABLED === "true" &&
  process.env.ACADEMY_ENABLED === "true" &&
  process.env.ACADEMY_APPROVED === "true";
export function termsReady() {
  // Existing draft terms are never authorised for live acceptance.
  if (
    process.env.VERCEL_ENV !== "preview" &&
    agreementVersion.includes("draft")
  )
    return false;
  return process.env.ACADEMY_TRAINER_TERMS_APPROVED === agreementVersion;
}
export type TrainerRecord = Overview["trainers"][number];
export type WorkspaceData = {
  trainer: TrainerRecord | null;
  courses: Course[];
  instructors: NonNullable<Overview["instructors"]>;
  partnersEnabled: boolean;
  canApply: boolean;
  canPublish?: boolean;
};
type Raw = Pick<Overview, "trainers" | "instructors" | "courses" | "userId">;
const forbidden = (): never => {
  throw new AccessError("FORBIDDEN", 403);
};
export function verified(
  t: { status: string; verified_until: string | null },
  until = Date.now(),
) {
  return (
    t.status === "verified" &&
    (t.verified_until === null || Date.parse(t.verified_until) > until)
  );
}
export function trainingStatus(t: TrainerRecord) {
  switch (t.status) {
    case "verified":
      return verified(t) ? "Verified" : "Verification expired";
    case "pending":
      return "Under review";
    case "suspended":
      return "Training suspended";
    case "rejected":
      return "Application not approved";
    default:
      return "Contact the review team";
  }
}
export function canManage(data: WorkspaceData) {
  const t = data.trainer;
  return (
    !!t &&
    verified(t) &&
    (t.kind === "trainer" || (t.kind === "partner" && data.partnersEnabled))
  );
}
export function scopedWorkspace(
  raw: Raw,
  account: Account,
  partnersEnabled: boolean,
): WorkspaceData {
  requireProfessional(account);
  if (!raw || raw.userId !== account.id) return forbidden();
  const actor = account.id,
    t = raw.trainers.find((t) => t.user_id === actor);
  const allowed =
    !!t &&
    verified(t) &&
    (t.kind === "trainer" || (t.kind === "partner" && partnersEnabled));
  // Never send an entire overview to the browser. It also contains bookings,
  // unrelated providers, evidence, private share codes and financial details.
  const trainer = t
    ? {
        user_id: actor,
        kind: t.kind,
        name: t.name,
        status: t.status,
        verified_until: t.verified_until,
        ...(allowed
          ? {
              description: t.description,
              biography: t.biography,
              profile_image_url: t.profile_image_url,
              cover_image_url: t.cover_image_url,
              portfolio: t.portfolio,
            }
          : {}),
      }
    : null;
  const courses = allowed
    ? raw.courses
        .filter((c) => c.trainer_id === actor)
        .map((c) => ({
          id: c.id,
          trainer_id: c.trainer_id,
          trainer_name: t.name,
          title: c.title,
          description: c.description,
          category: c.category,
          qualification: c.qualification,
          accreditation: c.accreditation,
          sessions: c.sessions,
          starts_at: c.starts_at,
          ends_at: c.ends_at,
          venue: c.venue,
          capacity: c.capacity,
          available: c.available,
          price_pence: c.price_pence,
          deposit_pence: c.deposit_pence,
          status: c.status,
          revision: c.revision,
          level: c.level,
          format: c.format,
          learning_outcomes: c.learning_outcomes,
          requirements: c.requirements,
          cancellation_terms: c.cancellation_terms,
          instructor_id: c.instructor_id,
          image_url: c.image_url,
          demonstration_url: c.demonstration_url,
        }))
    : [];
  const instructors =
    allowed && t.kind === "partner"
      ? (raw.instructors ?? [])
          .filter((i) => i.organisation_id === actor)
          .map((i) => ({
            id: i.id,
            organisation_id: actor,
            name: i.name,
            biography: i.biography,
            status:
              i.status === "verified" && !verified(i) ? "expired" : i.status,
            verified_until: i.verified_until,
          }))
      : [];
  return {
    trainer,
    courses,
    instructors,
    partnersEnabled,
    canApply: termsReady() && (!t || t.status === "rejected"),
  };
}
export async function loadWorkspace(
  db: SqlClient,
  account: Account,
): Promise<WorkspaceData | null> {
  requireProfessional(account);
  if (!managementReady()) return null;
  if (process.env.ACADEMY_BROWSING_ENABLED === "false") return forbidden();
  const access = (
    await db.query<{
      feature: string;
      access: { mode: ReleaseMode; invited: boolean };
    }>(
      "SELECT feature, beauty.feature_release_access(feature,$1::uuid) AS access FROM unnest(ARRAY['academy','academy-partnerships']) AS f(feature)",
      [account.id],
    )
  ).rows;
  const allowed = (key: string) => {
    const grant = access.find((r) => r.feature === key)?.access;
    return (
      !!grant &&
      releaseModes.includes(grant.mode) &&
      releaseDecision({
        mode: grant.mode,
        authorised: true,
        owner: false,
        invited: grant.invited === true,
        prerequisitesSatisfied:
          grant.mode !== "public" ||
          process.env.ACADEMY_PUBLIC_ACTIVATION_APPROVED === "true",
        operation: "new_activity",
      }).available
    );
  };
  if (!allowed("academy")) return forbidden();
  const partnersEnabled = allowed("academy-partnerships");
  const result = await db.query<{ data: Raw }>(
    "SELECT beauty.academy_overview(false,false,$1) AS data",
    [partnersEnabled],
  );
  return {
    ...scopedWorkspace(result.rows[0].data, account, partnersEnabled),
    canPublish:
      process.env.ACADEMY_COURSE_PUBLICATION_ENABLED === "true" &&
      process.env.ACADEMY_PUBLIC_ACTIVATION_APPROVED === "true",
  };
}

export async function changeWorkspace(
  db: SqlClient,
  account: Account,
  body: unknown,
) {
  requireProfessional(account);
  const parsed = trainerChange.safeParse(body);
  if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
  const v = parsed.data,
    data = await loadWorkspace(db, account);
  if (!data) return forbidden();
  const { trainer, partnersEnabled, instructors, courses } = data;
  if (v.action === "apply") {
    if (!data.canApply || (v.kind === "partner" && !partnersEnabled))
      return forbidden();
  } else {
    if (!trainer || !canManage(data)) return forbidden();
    if (v.action === "publishCourse") {
      if (
        !data.canPublish ||
        !courses.some(
          (c) =>
            c.id === v.id && c.status === "draft" && c.revision === v.revision,
        )
      )
        return forbidden();
    }
    if (v.action === "saveInstructor") {
      if (
        trainer.kind !== "partner" ||
        !partnersEnabled ||
        (v.id && !instructors.some((i) => i.id === v.id))
      )
        return forbidden();
    }
    if (v.action === "save") {
      if (v.id && !courses.some((c) => c.id === v.id && c.status === "draft"))
        return forbidden();
      const end = Date.parse(v.ends_at);
      if (!verified(trainer, end)) return forbidden();
      if (trainer.kind === "partner") {
        if (
          !instructors.some((i) => i.id === v.instructor_id && verified(i, end))
        )
          return forbidden();
      } else if (v.instructor_id) return forbidden();
    }
  }
  // Independent SQL ownership, safety and publication checks remain mandatory.
  // This boundary grants no Owner, learner or payment capability.
  const saved = await db.query<{ id: string }>(
    "SELECT beauty.academy_manage($1::jsonb,$2,false) AS id",
    [JSON.stringify(v), partnersEnabled],
  );
  if (!saved.rows[0]?.id) throw new AccessError("INVALID_REQUEST", 409);
}
