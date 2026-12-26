import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { paymentReturnOrigin } from "@/modules/payments/return-url";
import { releaseAvailable } from "@/modules/release-control/server";
import {
  trainerConnectStatus,
  trainerOnboarding,
} from "@/modules/academy/connect";
import { z } from "zod";
export async function GET() {
  try {
    return json(await trainerConnectStatus());
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const valid = z
      .object({ accepted: z.literal(true) })
      .strict()
      .safeParse(await smallJson(request, 1024));
    if (!valid.success) throw new AccessError("INVALID_REQUEST", 400);
    if (!(await releaseAvailable("academy")))
      throw new AccessError("UNAVAILABLE", 404);
    return json(await trainerOnboarding(paymentReturnOrigin(request)));
  } catch (error) {
    return apiError(error);
  }
}
