import { analyticsResponse } from "@/modules/professional-business/analytics-api";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
export async function GET(request: Request) {
  return analyticsResponse(request, (a) =>
    requireBusinessSuite(a.professionalId!),
  );
}
