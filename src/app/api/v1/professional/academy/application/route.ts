import { z } from "zod";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { scheduleNotificationDelivery } from "@/modules/notifications/schedule";
import {
  readIntake,
  receiptName,
  submitIntake,
  replyToReview,
} from "@/modules/academy/trainer-intake";
import { loadWorkspace } from "@/modules/academy/professional-workspace";
import { academyBrowsingAccess } from "@/modules/academy/public-catalogue";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = await smallJson(request, 16000);
    if (!(await academyBrowsingAccess()).available)
      throw new AccessError("FORBIDDEN", 403);
    const jar = await cookies();
    const ip = request.headers.get("x-vercel-forwarded-for") || "unknown";
    const rateKey = createHmac(
      "sha256",
      process.env.CRON_SECRET || process.env.DATABASE_URL || "local-support",
    )
      .update(ip)
      .digest("hex");
    const result = await withAccount("professional", async (db, account) => {
      if (await loadWorkspace(db, account))
        throw new AccessError("INVALID_REQUEST", 409);
      const key = receiptName(account.id);
      const existing = await readIntake(db, account, jar.get(key)?.value);
      if (existing && existing.status !== "resolved")
        throw new AccessError("INVALID_REQUEST", 409);
      const saved = await submitIntake(db, account, input, rateKey);
      return { ...saved, key };
    });
    jar.set(result.key, result.receipt, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 90 * 86400,
    });
    scheduleNotificationDelivery();
    return json({ reference: result.id }, 201);
  } catch (e) {
    if (e instanceof Error && e.message === "SUPPORT_RATE_LIMIT")
      return json({ error: { code: "RATE_LIMITED" } }, 429);
    return apiError(e, {
      operation: "academy.application",
      code: "SUBMISSION_UNAVAILABLE",
    });
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const reply = z
      .object({ message: z.string().trim().min(10).max(2000) })
      .strict()
      .safeParse(await smallJson(request, 12000));
    if (!reply.success) throw new AccessError("INVALID_REQUEST", 400);
    const jar = await cookies();
    await withAccount("professional", (db, account) =>
      replyToReview(
        db,
        account,
        jar.get(receiptName(account.id))?.value,
        reply.data.message,
      ),
    );
    scheduleNotificationDelivery();
    return json({ saved: true });
  } catch (e) {
    if (e instanceof Error && e.message === "SUPPORT_RATE_LIMIT")
      return json({ error: { code: "RATE_LIMITED" } }, 429);
    return apiError(e, {
      operation: "academy.reply",
      code: "REPLY_UNAVAILABLE",
    });
  }
}
