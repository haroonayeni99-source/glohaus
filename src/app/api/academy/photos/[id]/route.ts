import { academyVideoPath } from "@/modules/academy/videos";
import { z } from "zod";
import { get } from "@vercel/blob";
import { withIdentity } from "@/lib/db";
import { academyBrowsingAccess } from "@/modules/academy/public-catalogue";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (
    !z.uuid().safeParse(id).success ||
    !(await academyBrowsingAccess()).available
  )
    return new Response("Not found", { status: 404 });
  try {
    const photo = await withIdentity("", async (db) => {
      const ready = (
        await db.query<{ ready: boolean }>(
          "SELECT to_regprocedure('beauty.academy_public_photo(uuid,boolean)') IS NOT NULL AS ready",
        )
      ).rows[0]?.ready;
      if (!ready) return null;
      return (
        await db.query<{
          photo: { blob_path: string; mime_type: string } | null;
        }>("SELECT beauty.academy_public_photo($1,true) AS photo", [id])
      ).rows[0]?.photo;
    });
    if (
      !photo ||
      (!(
        photo.mime_type === "image/webp" &&
        /^academy\/photos\/[a-zA-Z0-9/_-]+\.webp$/.test(photo.blob_path)
      ) &&
        !academyVideoPath(photo.blob_path, photo.mime_type))
    )
      return new Response("Not found", { status: 404 });
    const result = await get(photo.blob_path, {
      access: "private",
      abortSignal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(10000),
      ]),
    });
    if (result?.statusCode !== 200)
      return new Response("Not found", { status: 404 });
    return new Response(result.stream, {
      headers: {
        "Content-Type": photo.mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Unavailable", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}
