import { randomUUID } from "node:crypto";
import { put, del } from "@vercel/blob";
import { withAccount } from "@/lib/api-account";
import { withOwner } from "@/modules/admin/repository";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { sanitizeImage } from "@/modules/media/image";
import { photoSubmission, photoDecision } from "@/modules/academy/photos";
import { releaseAvailable } from "@/modules/release-control/server";
import type { SqlClient } from "@/modules/accounts/repository";
import { z } from "zod";
function enabled() {
  if (
    process.env.ACADEMY_ENABLED !== "true" ||
    process.env.ACADEMY_APPROVED !== "true"
  )
    throw new AccessError("UNAVAILABLE", 503);
}
export async function GET(request: Request) {
  try {
    enabled();
    const q = new URL(request.url).searchParams,
      course = z.uuid().safeParse(q.get("course")),
      trainer = z.uuid().safeParse(q.get("trainer"));
    if (course.success === trainer.success)
      throw new AccessError("INVALID_REQUEST", 400);
    const owner = q.get("owner") === "1",
      load = async (db: SqlClient) =>
        (
          await db.query<{ photos: unknown[] }>(
            trainer.success
              ? "SELECT beauty.academy_profile_photo_list($1,$2) AS photos"
              : "SELECT beauty.academy_photo_list($1,$2) AS photos",
            [trainer.success ? trainer.data : course.data, owner],
          )
        ).rows[0];
    return json(
      owner ? await withOwner(load) : await withAccount(undefined, load),
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    enabled();
    assertSameOrigin(request);
    const input = await smallJson(request, 4250000),
      owner = new URL(request.url).searchParams.get("owner") === "1",
      decision = photoDecision.safeParse(input);
    if (decision.success) {
      const save = async (db: SqlClient) =>
        (
          await db.query("SELECT beauty.academy_photo_decision($1,$2)", [
            JSON.stringify(decision.data),
            owner,
          ])
        ).rows[0];
      return json(
        owner ? await withOwner(save) : await withAccount(undefined, save),
      );
    }
    if (owner) throw new AccessError("INVALID_REQUEST", 400);
    if (!(await releaseAvailable("academy", true)))
      throw new AccessError("UNAVAILABLE", 404);
    const parsed = photoSubmission.safeParse(input);
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      throw new AccessError("UNAVAILABLE", 503);
    const actor = await withAccount(
      undefined,
      async (db) =>
        (
          await db.query<{ actor: string }>(
            parsed.data.destination === "course"
              ? "SELECT beauty.academy_photo_upload_access($1) AS actor"
              : "SELECT beauty.academy_profile_photo_upload_access($1) AS actor",
            [
              parsed.data.destination === "course"
                ? parsed.data.courseId
                : parsed.data.trainerId,
            ],
          )
        ).rows[0].actor,
    );
    let bytes: Buffer;
    try {
      bytes = await sanitizeImage(Buffer.from(parsed.data.base64, "base64"));
    } catch {
      throw new AccessError("INVALID_REQUEST", 400);
    }
    const id = randomUUID(),
      blobPath = `academy/photos/${actor}/${id}.webp`,
      blob = await put(blobPath, bytes, {
        access: "private",
        contentType: "image/webp",
        addRandomSuffix: false,
      });
    try {
      const metadata = { ...parsed.data, base64: undefined };
      await withAccount(undefined, (db) =>
        db.query("SELECT beauty.academy_photo_register($1)", [
          JSON.stringify({ ...metadata, id, blobPath }),
        ]),
      );
    } catch (e) {
      await del(blob.url).catch(() =>
        console.error("Private Academy photo requires orphan cleanup"),
      );
      throw e;
    }
    return json({ id, status: "pending" }, 201);
  } catch (e) {
    return apiError(e);
  }
}
