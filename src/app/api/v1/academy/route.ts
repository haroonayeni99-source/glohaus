import { publicAcademyProjection } from "@/modules/academy/public-projection";
import { withIdentity } from "@/lib/db";
import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { withOwner } from "@/modules/admin/repository";
import { AccessError } from "@/modules/accounts/domain";
import type { SqlClient } from "@/modules/accounts/repository";
import { academyPaymentsReady } from "@/modules/academy/payments";
import { academyAction } from "@/modules/academy/contract";
import { releaseAvailable } from "@/modules/release-control/server";

async function gates(existing: boolean) {
  if (!existing && !(await releaseAvailable("academy")))
    throw new AccessError("UNAVAILABLE", 404);
  return {
    partnersEnabled:
      !existing && (await releaseAvailable("academy-partnerships")),
    paymentsEnabled: academyPaymentsReady(),
    klarnaEnabled:
      !existing &&
      academyPaymentsReady() &&
      process.env.ACADEMY_KLARNA_APPROVED === "true",
  };
}
export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    if (query.get("public") === "1") {
      const flags = await gates(false);
      const data = await withIdentity(
        "",
        async (db) =>
          (
            await db.query<{ data: Record<string, unknown> }>(
              "SELECT beauty.academy_public_catalogue($1) AS data",
              [flags.partnersEnabled],
            )
          ).rows[0].data,
      );
      return json({
        ...publicAcademyProjection(data, true),
        userId: "",
        bookings: [],
        cases: [],
        partnersEnabled: flags.partnersEnabled,
        klarnaEnabled: false,
        paymentsEnabled: false,
      });
    }
    const owner = query.get("owner") === "1";
    // An acquisition pause must not lock the verified Owner out of
    // disputes, cancellations and records. withOwner still checks MFA.
    const existing =
      query.get("existing") === "1" ||
      (owner && !(await releaseAvailable("academy")));
    const flags = await gates(existing);
    const load = async (db: SqlClient) => {
      const data = (
        await db.query<{ data: Record<string, unknown> }>(
          "SELECT beauty.academy_overview($1,$2,$3) AS data",
          [owner, existing, flags.partnersEnabled],
        )
      ).rows[0].data;
      if (owner || existing) return data;
      const catalogue = (
        await db.query<{
          data: {
            trainers: { user_id: string }[];
            courses: { id: string; instructor?: unknown }[];
          };
        }>("SELECT beauty.academy_public_catalogue($1) AS data", [
          flags.partnersEnabled,
        ])
      ).rows[0].data;
      const own = data.trainers as { user_id: string }[];
      return {
        ...data,
        publicCourseIds: catalogue.courses.map((course) => course.id),
        courses: (data.courses as { id: string }[]).map((course) => ({
          ...course,
          instructor: catalogue.courses.find((c) => c.id === course.id)
            ?.instructor,
        })),
        trainers: [
          ...own,
          ...catalogue.trainers.filter(
            (trainer) => !own.some((t) => t.user_id === trainer.user_id),
          ),
        ],
      };
    };
    const data = owner
      ? await withOwner(load)
      : await withAccount(undefined, load);
    return json({ ...data, ...flags });
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = academyAction.safeParse(await smallJson(request, 16384));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    const { action } = input.data;
    if (action === "book" && !academyPaymentsReady())
      throw new AccessError("UNAVAILABLE", 503);
    const flags = await gates(
      [
        "cancel",
        "cancelCourse",
        "reschedule",
        "attendance",
        "checkIn",
        "confirmAttendance",
        "caseEvidence",
        "requestEvidence",
        "reopenRefund",
        "review",
        "case",
        "resolve",
      ].includes(action) ||
        (input.data.action === "verify" && input.data.status === "suspended"),
    );
    const save = async (db: SqlClient) =>
      (
        await db.query<{ id: string }>(
          ["caseEvidence", "requestEvidence"].includes(action)
            ? "SELECT beauty.academy_case_message($1::jsonb) AS id"
            : "SELECT beauty.academy_manage($1::jsonb,$2,$3) AS id",
          ["caseEvidence", "requestEvidence"].includes(action)
            ? [JSON.stringify(input.data)]
            : [
                JSON.stringify(input.data),
                flags.partnersEnabled,
                flags.klarnaEnabled,
              ],
        )
      ).rows[0];
    const saved = [
      "verify",
      "verifyInstructor",
      "publish",
      "resolve",
      "requestEvidence",
      "reopenRefund",
    ].includes(action)
      ? await withOwner(save)
      : await withAccount(undefined, save);
    scheduleNotificationDelivery();
    return json(saved);
  } catch (e) {
    if (
      e instanceof Error &&
      "code" in e &&
      ["23505", "23514", "23502", "22007", "22008"].includes(String(e.code))
    )
      return json({ error: { code: "INVALID_REQUEST" } }, 409);
    if (e instanceof Error && e.message === "PAYMENT_REQUIRED")
      return json({ error: { code: "PAYMENT_REQUIRED" } }, 409);
    return apiError(e);
  }
}
