import { withOwner } from "@/modules/admin/repository";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  ownerPerformance,
  performanceQuery,
} from "@/modules/owner-performance/repository";
export async function GET(request: Request) {
  try {
    const parsed = performanceQuery.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success) throw new AccessError("INVALID_REQUEST", 400);
    const report = await withOwner((db) => ownerPerformance(db, parsed.data));
    if (!report) throw new AccessError("UNAVAILABLE", 503);
    return json(report);
  } catch (e) {
    return apiError(e);
  }
}
