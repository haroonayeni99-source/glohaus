import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import { statementPdf } from "@/modules/professional-business/pdf-statement";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!z.uuid().safeParse(id).success)
      throw new AccessError("INVALID_REQUEST", 400);
    const data = await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      const booking = (
        await db.query(
          "SELECT id,service_name,starts_at,ends_at,status,created_at,cancelled_at,cancellation_actor,cancellation_reason,completed_at FROM beauty.bookings WHERE id=$1 AND professional_id=$2",
          [id, a.professionalId],
        )
      ).rows[0];
      if (!booking) throw new AccessError("FORBIDDEN", 403);
      const evidence = (
        await db.query<{ data: Record<string, unknown> }>(
          "SELECT beauty.my_booking_evidence($1) AS data",
          [id],
        )
      ).rows[0].data;
      return {
        generatedAt: new Date().toISOString(),
        ...evidence,
        notice:
          "Recorded GLOHAUS appointment evidence. This is not a legal determination or a guarantee that a dispute will be decided in your favour.",
      };
    });
    if (new URL(_request.url).searchParams.get("format") === "pdf") {
      const text=JSON.stringify(data,null,2);
      if(text.length>60000)throw new AccessError("INVALID_REQUEST",413);
      return new Response(new Uint8Array(await statementPdf("Private appointment evidence",text.split("\n"))),{headers:{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="glohaus-appointment-${id}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    }
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="glohaus-appointment-${id}.json"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
