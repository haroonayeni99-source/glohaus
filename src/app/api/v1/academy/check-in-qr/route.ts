import QRCode from "qrcode";
import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
export async function GET(request: Request) {
  try {
    const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("bookingId"));
    if (!id.success) throw new AccessError("INVALID_REQUEST", 400);
    const code = await withAccount(undefined, async db => {
      const data = (await db.query<{ data: { bookings: { id: string; check_in_code?: string | null }[] } }>(
        "SELECT beauty.academy_overview(false,true,false) AS data",
      )).rows[0].data;
      const booking = data.bookings.find(b => b.id === id.data);
      if (!booking?.check_in_code) throw new AccessError("FORBIDDEN", 403);
      return booking.check_in_code;
    });
    const bytes = await QRCode.toBuffer(`glohaus:academy:${id.data}:${code}`, { width: 512, margin: 4 });
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "image/png", "Content-Disposition": 'attachment; filename="glohaus-academy-check-in.png"',
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return apiError(error); }
}
