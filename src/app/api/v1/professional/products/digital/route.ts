import { randomUUID } from "node:crypto";
import { z } from "zod";
import { put, del } from "@vercel/blob";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  assertDigitalDeliveryReady,
  validateDigitalPdf,
} from "@/modules/shop/digital";
export async function GET() {
  try {
    assertDigitalDeliveryReady();
    return json(
      await withAccount(
        "professional",
        async (db) =>
          (
            await db.query<{ data: unknown }>(
              "SELECT beauty.my_digital_product_configuration() AS data",
            )
          ).rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  let path: string | undefined;
  try {
    assertDigitalDeliveryReady();
    assertSameOrigin(request);
    if (Number(request.headers.get("content-length")) > 5300000)
      throw new AccessError("INVALID_REQUEST", 400);
    const form = await request.formData(),
      id = form.get("productId"),
      file = form.get("file");
    if (
      !z.uuid().safeParse(id).success ||
      !(file instanceof File) ||
      file.type !== "application/pdf"
    )
      throw new AccessError("INVALID_REQUEST", 400);
    const owned = await withAccount(
      "professional",
      async (db) =>
        (
          await db.query<{ data: { id: string; status: string }[] }>(
            "SELECT beauty.my_digital_product_configuration() AS data",
          )
        ).rows[0].data,
    );
    if (!owned.some((p) => p.id === id && p.status === "draft"))
      throw new AccessError("FORBIDDEN", 403);
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      throw new AccessError("UNAVAILABLE", 503);
    const bytes = await validateDigitalPdf(new Uint8Array(await file.arrayBuffer()));
    path = `digital-products/${id}/${randomUUID()}.pdf`;
    const uploaded = await put(path, Buffer.from(bytes), {
      access: "private",
      contentType: "application/pdf",
      addRandomSuffix: false,
    });
    const filename =
      file.name
        .replace(/[^a-zA-Z0-9_. -]/g, "_")
        .slice(0, 95)
        .replace(/\.pdf$/i, "") + ".pdf";
    const result = await withAccount(
      "professional",
      async (db) =>
        (
          await db.query<{ id: string }>(
            "SELECT beauty.attach_my_digital_product($1,$2,$3,$4) AS id",
            [id, uploaded.pathname, filename, bytes.length],
          )
        ).rows[0],
    );
    return json(result, 201);
  } catch (e) {
    if (path) await del(path).catch(() => {});
    return apiError(e);
  }
}
