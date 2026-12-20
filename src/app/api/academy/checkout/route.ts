import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { paymentReturnOrigin } from "@/modules/payments/return-url";
import {
  academyCheckout,
  academyProcessor,
  type Quote,
} from "@/modules/academy/payments";
import { releaseAvailable } from "@/modules/release-control/server";
import { AccessError } from "@/modules/accounts/domain";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = z
      .object({ bookingId: z.string().uuid() })
      .strict()
      .safeParse(await smallJson(request, 1024));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    const id = input.data.bookingId;
    const client = academyProcessor();
    const q = await withAccount(
      undefined,
      async (db) =>
        (
          await db.query<{ quote: Quote }>(
            "SELECT beauty.academy_quote($1) AS quote",
            [id],
          )
        ).rows[0].quote,
    );
    if (q.stage === "initial" && !(await releaseAvailable("academy")))
      throw new AccessError("FORBIDDEN", 403);
    const { params, key } = academyCheckout(
      id,
      q,
      paymentReturnOrigin(request),
    );
    const session = await client.checkout.sessions.create(params, {
      idempotencyKey: key,
    });
    if (!session.url || session.livemode || session.status !== "open")
      throw new AccessError("UNAVAILABLE", 409);
    return json({ url: session.url });
  } catch (error) {
    return apiError(error);
  }
}
