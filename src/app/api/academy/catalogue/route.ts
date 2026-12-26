import {
  academyBrowsingAccess,
  publicAcademyCatalogue,
} from "@/modules/academy/public-catalogue";
import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
export async function GET() {
  try {
    const access = await academyBrowsingAccess();
    if (!access.available)
      throw new AccessError("UNAVAILABLE", access.visible ? 503 : 404);
    return json(await publicAcademyCatalogue());
  } catch (error) {
    return apiError(error);
  }
}
