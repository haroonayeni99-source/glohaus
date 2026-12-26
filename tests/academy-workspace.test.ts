import { it, describe, expect, beforeEach, afterEach, vi } from "vitest";
import {
  scopedWorkspace,
  canManage,
  trainingStatus,
  changeWorkspace,
  loadWorkspace,
  verified,
} from "@/modules/academy/professional-workspace";
import { trainerChange } from "@/modules/academy/trainer-change";
import {
  academyCategories,
  agreementVersion,
} from "@/modules/academy/contract";
import type { Account } from "@/modules/accounts/domain";
import type { Overview, Course } from "@/components/academy/trainer-forms";

const actor = "10101010-1515-4678-8234-123456789abc",
  other = "20202020-1717-4678-8234-123456789abc",
  instructorId = "30303030-1717-4678-8234-123456789abc";
const pro = {
  id: actor,
  professionalId: "profile",
  roles: ["professional"],
  authId: "auth",
  email: "qa@example.test",
  status: "active",
  displayName: "Team",
} as Account;
const trainer = {
  user_id: actor,
  status: "verified",
  kind: "partner",
  name: "Training",
  verified_until: "2101-01-01T00:00:00Z",
  evidence: "private proof",
};
const instructor = {
  organisation_id: actor,
  status: "verified",
  name: "Educator",
  id: instructorId,
  verified_until: "2101-01-01T00:00:00Z",
  evidence: "private proof",
};
const course = {
  id: other,
  title: "Nail training",
  description: "Practice safe nail preparation.",
  category: academyCategories[0],
  status: "draft",
  venue: "Classroom one",
  qualification: "attendance",
  accreditation: null,
  price_pence: 10000,
  deposit_pence: null,
  starts_at: "2099-03-01T10:00:00Z",
  ends_at: "2099-03-01T14:00:00Z",
  capacity: 6,
  instructor_id: instructorId,
};
const fields = { ...course, status: undefined };
delete (fields as { status?: string }).status;
const edit = {
  action: "save",
  ...fields,
  sessions: [{ starts_at: course.starts_at, ends_at: course.ends_at }],
};
const raw = {
  userId: actor,
  trainers: [trainer],
  instructors: [instructor],
  courses: [
    {
      ...course,
      trainer_id: actor,
      share_code: "private code",
    } as unknown as Course,
  ],
};
const query = vi.fn(),
  db = { query };
function scenario(
  record: Overview["trainers"][number] | null = trainer,
  partnersEnabled = true,
) {
  query.mockReset();
  query.mockResolvedValueOnce({
    rows: ["academy", ...(partnersEnabled ? ["academy-partnerships"] : [])].map(
      (feature) => ({
        feature,
        access: { mode: "invite_only", invited: true },
      }),
    ),
  });
  query.mockResolvedValueOnce({
    rows: [{ data: { ...raw, trainers: record ? [record] : [] } }],
  });
  query.mockResolvedValueOnce({ rows: [{ id: actor }] });
}
beforeEach(() => {
  for (const key of [
    "ACADEMY_COURSE_MANAGEMENT_ENABLED",
    "OWNER_RELEASE_CONTROLS_ENABLED",
    "ACADEMY_ENABLED",
    "ACADEMY_APPROVED",
  ])
    vi.stubEnv(key, "true");
  vi.stubEnv("ACADEMY_TRAINER_TERMS_APPROVED", "");
  scenario();
});
afterEach(() => vi.unstubAllEnvs());
describe("Academy professional boundary", () => {
  it("does not query the operational database before release", async () => {
    vi.stubEnv("ACADEMY_COURSE_MANAGEMENT_ENABLED", "");
    expect(await loadWorkspace(db, pro)).toBeNull();
    await expect(changeWorkspace(db, pro, edit)).rejects.toMatchObject({
      status: 403,
    });
    expect(query).not.toHaveBeenCalled();
  });
  it("rejects customers and Owners without a professional profile and mismatched actors", () => {
    for (const roles of [["customer"], ["owner"]])
      expect(() =>
        scopedWorkspace(raw, { ...pro, roles } as Account, true),
      ).toThrow();
    expect(() =>
      scopedWorkspace({ ...raw, userId: other }, pro, true),
    ).toThrow();
    expect(() =>
      scopedWorkspace(raw, { ...pro, professionalId: null }, true),
    ).toThrow();
  });
  it("does not ship evidence, share codes, other organisations, money records or other trainers' courses", () => {
    const data = scopedWorkspace(
      {
        ...raw,
        courses: [
          ...raw.courses,
          { ...raw.courses[0], trainer_id: other, title: "unrelated" },
        ],
        instructors: [
          instructor,
          { ...instructor, organisation_id: other, name: "unrelated" },
        ],
      },
      pro,
      true,
    );
    expect(data.courses).toHaveLength(1);
    expect(data.instructors).toHaveLength(1);
    expect(JSON.stringify(data)).not.toMatch(
      /private proof|private code|unrelated|bookings|payments|evidence/,
    );
    expect(canManage(data)).toBe(true);
  });
  it.each(["pending", "suspended", "rejected"])(
    "reports %s without authorising management",
    async (status) => {
      const subject = { ...trainer, status };
      const data = scopedWorkspace({ ...raw, trainers: [subject] }, pro, true);
      expect(canManage(data)).toBe(false);
      expect(data.courses).toEqual([]);
      expect(data.instructors).toEqual([]);
      expect(trainingStatus(subject)).not.toBe("Verified");
      scenario(subject);
      await expect(changeWorkspace(db, pro, edit)).rejects.toMatchObject({
        status: 403,
      });
      expect(query).toHaveBeenCalledTimes(2);
    },
  );
  it("requires current provider and assigned instructor verification through the last session", async () => {
    const expired = { ...trainer, verified_until: "2020-01-01T00:00:00Z" };
    expect(verified(expired)).toBe(false);
    expect(trainingStatus(expired)).toMatch(/expired/);
    scenario({ ...trainer, verified_until: course.ends_at });
    await expect(changeWorkspace(db, pro, edit)).rejects.toMatchObject({
      status: 403,
    });
    scenario();
    await expect(
      changeWorkspace(db, pro, { ...edit, instructor_id: other }),
    ).rejects.toMatchObject({ status: 403 });
    scenario();
    await expect(
      changeWorkspace(db, pro, { ...edit, instructor_id: null }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("allows draft management for the verified organisation but no independent publication or financial action", async () => {
    await changeWorkspace(db, pro, edit);
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining("academy_manage($1::jsonb,$2,false)"),
      [JSON.stringify(trainerChange.parse(edit)), true],
    );
    for (const action of [
      "publish",
      "verify",
      "verifyInstructor",
      "book",
      "checkout",
      "payout",
      "refund",
      "cancelCourse",
      "resolve",
      "unknown",
    ]) {
      await expect(
        changeWorkspace(db, pro, { action, id: actor }),
      ).rejects.toMatchObject({ status: 400 });
    }
    expect(query).toHaveBeenCalledTimes(3);
  });
  it("cannot edit another organisation’s instructors, other providers’ courses or bypass the partnerships control", async () => {
    const teacher = {
      action: "saveInstructor",
      name: "Teacher",
      evidence: "Reference from the awarding body",
    };
    await expect(
      changeWorkspace(db, pro, { ...teacher, id: other }),
    ).rejects.toMatchObject({ status: 403 });
    scenario();
    await expect(
      changeWorkspace(db, pro, { ...edit, id: actor }),
    ).rejects.toMatchObject({ status: 403 });
    scenario(trainer, false);
    await expect(changeWorkspace(db, pro, teacher)).rejects.toMatchObject({
      status: 403,
    });
    scenario();
    await changeWorkspace(db, pro, teacher);
    expect(query).toHaveBeenCalledTimes(3);
  });
  it("accepts independent draft courses only without an organisation’s instructor", async () => {
    const independent = { ...trainer, kind: "trainer" };
    scenario(independent, false);
    await expect(changeWorkspace(db, pro, edit)).rejects.toMatchObject({
      status: 403,
    });
    scenario(independent, false);
    await changeWorkspace(db, pro, { ...edit, instructor_id: null });
    expect(query).toHaveBeenCalledTimes(3);
    scenario(independent, false);
    await expect(
      changeWorkspace(db, pro, {
        action: "saveInstructor",
        name: "Trainer",
        evidence: "Reference",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("blocks terms by default and never accepts draft financial terms in production", async () => {
    const apply = {
      action: "apply",
      kind: "partner",
      name: "Team",
      evidence: "Professional references",
      agreement: agreementVersion,
      accepted: true,
    };
    scenario(null);
    await expect(changeWorkspace(db, pro, apply)).rejects.toMatchObject({
      status: 403,
    });
    vi.stubEnv("ACADEMY_TRAINER_TERMS_APPROVED", agreementVersion);
    vi.stubEnv("VERCEL_ENV", "production");
    scenario(null);
    await expect(changeWorkspace(db, pro, apply)).rejects.toMatchObject({
      status: 403,
    });
    vi.stubEnv("VERCEL_ENV", "preview");
    scenario(null);
    await changeWorkspace(db, pro, apply);
    scenario(null, false);
    await expect(changeWorkspace(db, pro, apply)).rejects.toMatchObject({
      status: 403,
    });
    expect(trainerChange.safeParse({ ...apply, accepted: false }).success).toBe(
      false,
    );
  });
  it("fails closed for missing controls, anonymous invitations or paused release", async () => {
    for (const mode of [
      "paused",
      "hidden",
      "invite_only",
      "owner_only",
      "public",
      "coming_soon",
    ]) {
      query.mockReset().mockResolvedValueOnce({
        rows: [{ feature: "academy", access: { mode, invited: false } }],
      });
      await expect(changeWorkspace(db, pro, edit)).rejects.toMatchObject({
        status: 403,
      });
      expect(query).toHaveBeenCalledTimes(1);
    }
  });
  it("requires safe URLs, ordered sessions, valid capacity, modest deposits and exact scope", () => {
    expect(trainerChange.safeParse(edit).success).toBe(true);
    for (const invalid of [
      { sessions: [] },
      { sessions: [...edit.sessions, ...edit.sessions] },
      { ends_at: edit.starts_at },
      { id: "not-an-id" },
      { image_url: "https://user:pass@example.test/path" },
      { image_url: "http://example.test/photo" },
      { capacity: 0 },
      { trainer_id: other },
      { deposit_pence: course.price_pence },
      { qualification: "accredited", accreditation: null },
      { sessions: [{ ...edit.sessions[0], other: 1 }] },
    ])
      expect(trainerChange.safeParse({ ...edit, ...invalid }).success).toBe(
        false,
      );
  });
});
