import { withAccount } from "@/lib/api-account";
import { json, apiError } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import {
  analyticsPeriod,
  analyticsCsv,
  analyticsControls,
} from "@/modules/professional-business/analytics-request";
import { professionalAnalytics } from "@/modules/professional-business/analytics-repository";
export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams,
      period = analyticsPeriod(q),
      controls = analyticsControls(q),
      format = q.get("format");
    if (!period || !controls || (format && format !== "csv"))
      throw new AccessError("INVALID_REQUEST", 400);
    const data = await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      return professionalAnalytics(db, a.professionalId!, period);
    });
    if (format !== "csv") return json(data);
    return new Response(analyticsCsv(data, controls.grain, controls.metric), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="glohaus-analytics-${period.from}-${period.to}.csv"`,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
