import { analyticsResponse } from "@/modules/professional-business/analytics-api";
import { requireOwnerAnalyticsPreview } from "@/modules/professional-business/owner-preview";
export async function GET(request: Request) {
  return analyticsResponse(request, requireOwnerAnalyticsPreview);
}
