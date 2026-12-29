import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { withAccount } from "@/lib/api-account";
import { withIdentity } from "@/lib/db";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { releaseAvailable } from "@/modules/release-control/server";
import {
  academyVideoSubmission,
  academyVideoTypes,
  academyVideoPath,
} from "@/modules/academy/videos";
import { VIDEO_MAX_BYTES } from "@/modules/media/limits";
export async function POST(request: Request) {
  try {
    if (
      process.env.ACADEMY_ENABLED !== "true" ||
      process.env.ACADEMY_APPROVED !== "true" ||
      !process.env.BLOB_READ_WRITE_TOKEN
    )
      throw new AccessError("UNAVAILABLE", 503);
    const body = (await smallJson(request, 100000)) as HandleUploadBody;
    const response = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        assertSameOrigin(request);
        if (!(await releaseAvailable("academy", true)))
          throw new AccessError("UNAVAILABLE", 404);
        const metadata = academyVideoSubmission.parse(
          JSON.parse(clientPayload ?? "{}"),
        );
        const owner = await withAccount("professional", async (db, account) => {
          const ready = (
            await db.query<{ ready: boolean }>(
              "SELECT to_regprocedure('beauty.academy_video_register(jsonb)') IS NOT NULL AS ready",
            )
          ).rows[0]?.ready;
          if (!ready) throw new AccessError("UNAVAILABLE", 503);
          await db.query(
            "SELECT beauty.academy_profile_photo_upload_access($1)",
            [metadata.trainerId],
          );
          if (
            !pathname.startsWith(
              `academy/videos/${account.id}/${metadata.id}.`,
            ) ||
            !Object.values(academyVideoTypes).some(
              (ext) =>
                pathname ===
                `academy/videos/${account.id}/${metadata.id}.${ext}`,
            )
          )
            throw new AccessError("INVALID_REQUEST", 400);
          return { authId: account.authId, metadata, pathname };
        });
        return {
          allowedContentTypes: Object.keys(academyVideoTypes),
          maximumSizeInBytes: VIDEO_MAX_BYTES,
          addRandomSuffix: false,
          tokenPayload: JSON.stringify(owner),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const payload = JSON.parse(tokenPayload ?? "{}") as {
          authId: string;
          metadata: unknown;
          pathname: string;
        };
        const metadata = academyVideoSubmission.parse(payload.metadata);
        if (
          !payload.authId ||
          payload.pathname !== blob.pathname ||
          !academyVideoPath(blob.pathname, blob.contentType)
        )
          throw new AccessError("INVALID_REQUEST", 400);
        try {
          await withIdentity(payload.authId, (db) =>
            db.query("SELECT beauty.academy_video_register($1)", [
              JSON.stringify({
                ...metadata,
                blobPath: blob.pathname,
                mimeType: blob.contentType,
              }),
            ]),
          );
        } catch (error) {
          console.error(
            "Private Academy video registration requires reconciliation",
          );
          throw error;
        }
      },
    });
    return json(response);
  } catch (error) {
    return apiError(error);
  }
}
