import { createHmac } from "node:crypto";
import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  platformApplicationsReady,
  submitPlatformApplication,
} from "@/modules/applications/intake";
import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!platformApplicationsReady()) throw new AccessError("FORBIDDEN", 403);
    const body = await smallJson(request, 18000);
    const rateKey = createHmac(
      "sha256",
      process.env.CRON_SECRET || process.env.DATABASE_URL || "local-support",
    )
      .update(request.headers.get("x-vercel-forwarded-for") || "unknown")
      .digest("hex");
    const id = await withAccount("professional", (db, account) =>
      submitPlatformApplication(db, account, body, rateKey),
    );
    scheduleNotificationDelivery();
    return json({ reference: id }, 201);
  } catch (e) {
    return apiError(e);
  }
}
export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    if (!platformApplicationsReady()) throw new AccessError("FORBIDDEN", 403);
    const input = z
      .object({ id: z.uuid(), message: z.string().trim().min(10).max(2000) })
      .strict()
      .safeParse(await smallJson(request, 12000));
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db) => {
      await db.query("SELECT beauty.reply_my_application($1,$2)", [
        input.data.id,
        input.data.message,
      ]);
    });
    scheduleNotificationDelivery();
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
