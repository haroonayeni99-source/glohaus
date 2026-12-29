import { randomUUID } from "node:crypto";
import { z } from "zod";
import { put, del } from "@vercel/blob";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { readImageUpload } from "@/modules/media/upload";
import {
  platformApplicationsReady,
  type ApplicantCase,
} from "@/modules/applications/intake";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let path: string | undefined;
  try {
    assertSameOrigin(request);
    if (!platformApplicationsReady()) throw new AccessError("FORBIDDEN", 403);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success)
      throw new AccessError("INVALID_REQUEST", 400);
    const ticket = await withAccount(
      "professional",
      async (db) =>
        (
          await db.query<{ data: ApplicantCase }>(
            "SELECT beauty.my_application_case_by_id($1) AS data",
            [id],
          )
        ).rows[0].data,
    );
    if (ticket.evidence.length >= 5)
      throw new AccessError("INVALID_REQUEST", 400);
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      throw new AccessError("UNAVAILABLE", 503);
    const { image, altText } = await readImageUpload(request);
    const blob = await put(
      `support-evidence/${id}/${randomUUID()}.webp`,
      image,
      { access: "private", contentType: "image/webp", addRandomSuffix: true },
    );
    path = blob.pathname;
    const file = await withAccount(
      "professional",
      async (db) =>
        (
          await db.query<{ id: string }>(
            "SELECT beauty.attach_my_application_evidence($1,$2,$3) AS id",
            [id, blob.pathname, altText],
          )
        ).rows[0].id,
    );
    return json({ id: file }, 201);
  } catch (e) {
    if (path) await del(path).catch(() => {});
    return apiError(e);
  }
}
