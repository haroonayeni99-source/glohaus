import { z } from "zod";
import { get } from "@vercel/blob";
import { withAccount } from "@/lib/api-account";
import { withPaymentWorker } from "@/modules/payments/worker";
import { apiError } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  assertDigitalDeliveryReady,
  validateDigitalPdf,
} from "@/modules/shop/digital";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    assertDigitalDeliveryReady();
    const { id } = await params;
    if (!z.uuid().safeParse(id).success)
      throw new AccessError("INVALID_REQUEST", 400);
    const delivery = await withAccount(
      "customer",
      async (db) =>
        (
          await db.query<{
            data: {
              fileId: string;
              path: string;
              filename: string;
              customerId: string;
            } | null;
          }>("SELECT beauty.my_digital_delivery($1) AS data", [id])
        ).rows[0].data,
    );
    if (!delivery) return new Response("Not found", { status: 404 });
    const blob = await get(delivery.path, {
      access: "private",
      abortSignal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(15000),
      ]),
    });
    if (blob?.statusCode !== 200)
      return new Response("Not found", { status: 404 });
    const bytes = await validateDigitalPdf(
      new Uint8Array(await new Response(blob.stream).arrayBuffer()),
    );
    // Record access only after the authenticated original's private bytes exist.
    // A missing object or failed read never starts the release clock.
    await withPaymentWorker(async (db) => {
      await db.query("SELECT beauty.record_digital_delivery($1,$2,$3)", [
        id,
        delivery.customerId,
        delivery.fileId,
      ]);
    });
    return new Response(new Uint8Array(bytes).buffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Security-Policy": "sandbox; default-src 'none'",
        "Content-Disposition": `attachment; filename="${delivery.filename.replace(/[^a-zA-Z0-9_. -]/g, "_")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Length": String(bytes.length),
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
