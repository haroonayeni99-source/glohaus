import { z } from "zod";
import { get } from "@vercel/blob";
import { withAccount } from "@/lib/api-account";
import { apiError } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { platformApplicationsReady } from "@/modules/applications/intake";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  try {
    if (!platformApplicationsReady()) throw new AccessError("FORBIDDEN", 403);
    const { id, fileId } = await params;
    if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(fileId).success)
      throw new AccessError("INVALID_REQUEST", 400);
    const path = await withAccount(
      "professional",
      async (db) =>
        (
          await db.query<{ path: string | null }>(
            "SELECT beauty.my_application_evidence_path($1,$2) AS path",
            [id, fileId],
          )
        ).rows[0].path,
    );
    if (!path) return new Response("Not found", { status: 404 });
    const blob = await get(path, {
      access: "private",
      abortSignal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(10000),
      ]),
    });
    if (blob?.statusCode !== 200)
      return new Response("Not found", { status: 404 });
    return new Response(blob.stream, {
      headers: {
        "Content-Type": "image/webp",
        "Content-Disposition": 'inline; filename="application-evidence.webp"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
