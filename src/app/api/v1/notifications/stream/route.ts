import { createHash } from "node:crypto";
import { getIdentity } from "@/lib/identity";
import { withIdentity } from "@/lib/db";
import { authorize } from "@/modules/accounts/domain";
import { findAccount } from "@/modules/accounts/repository";
import { inAppNotifications } from "@/modules/notifications/repository";
import { apiError } from "@/lib/http";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    const identity = await getIdentity();
    const snapshot = () =>
      withIdentity(identity.authId, async (db) => {
        authorize(await findAccount(db, identity.authId), identity);
        return {
          notifications: await inAppNotifications(db),
          unread: (
            await db.query<{ count: number }>(
              "SELECT count(*)::integer AS count FROM beauty.in_app_notifications WHERE read_at IS NULL",
            )
          ).rows[0].count,
        };
      });
    const data = JSON.stringify(await snapshot());
    const id = createHash("sha256").update(data).digest("hex");
    // EventSource reconnects after EOF using retry/Last-Event-ID. Release the
    // server between snapshots instead of billing memory during idle waits.
    // Authorise every request; an ID only suppresses an unchanged payload.
    const event = request.headers.get("last-event-id") === id
      ? ": unchanged\n\n"
      : `id: ${id}\nevent: notifications\ndata: ${data}\n\n`;
    return new Response(`retry: 5000\n${event}`, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "private, no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
