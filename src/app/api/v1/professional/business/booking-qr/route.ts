import QRCode from "qrcode";
import { withAccount } from "@/lib/api-account";
import { apiError } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
export async function GET() {
  try {
    const slug = await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      const p = (
        await db.query<{ slug: string }>(
          "SELECT slug FROM beauty.public_professionals WHERE id=$1 AND slug IS NOT NULL",
          [a.professionalId],
        )
      ).rows[0];
      if (!p) throw new AccessError("INVALID_REQUEST", 409);
      return p.slug;
    });
    const image = await QRCode.toBuffer(
      `https://www.glohaus.shop/p/${encodeURIComponent(slug)}`,
      { width: 1024, margin: 4, errorCorrectionLevel: "M" },
    );
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": 'attachment; filename="glohaus-booking-qr.png"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
