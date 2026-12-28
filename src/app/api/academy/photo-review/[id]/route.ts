import { academyVideoPath } from "@/modules/academy/videos";
import { get } from "@vercel/blob";
import { withAccount } from "@/lib/api-account";
import { withOwner } from "@/modules/admin/repository";
import { apiError } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import type { SqlClient } from "@/modules/accounts/repository";
import { z } from "zod";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (
      process.env.ACADEMY_ENABLED !== "true" ||
      process.env.ACADEMY_APPROVED !== "true"
    )
      throw new AccessError("UNAVAILABLE", 503);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success)
      throw new AccessError("UNAVAILABLE", 404);
    const owner = new URL(request.url).searchParams.get("owner") === "1",
      load = async (db: SqlClient) =>
        (
          await db.query<{ photo: { blob_path: string; mime_type: string } }>(
            "SELECT beauty.academy_photo_private_path($1,$2) AS photo",
            [id, owner],
          )
        ).rows[0].photo;
    const photo = owner
      ? await withOwner(load)
      : await withAccount(undefined, load);
    if (
      !(
        photo.mime_type === "image/webp" &&
        /^academy\/photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(
          photo.blob_path,
        )
      ) &&
      !academyVideoPath(photo.blob_path, photo.mime_type)
    )
      throw new AccessError("UNAVAILABLE", 404);
    const result = await get(photo.blob_path, { access: "private" });
    if (!result || result.statusCode !== 200)
      throw new AccessError("UNAVAILABLE", 404);
    return new Response(result.stream, {
      headers: {
        "Content-Type": photo.mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
