import "server-only";
import {
  rebookingAutomationEnabled,
  setRebookingDeliveryGate,
} from "@/modules/notifications/rebooking";
import { withPaymentWorker } from "@/modules/payments/worker";
import { z } from "zod";
export async function prepareWaitingList() {
  const all = process.env.PROFESSIONAL_BUSINESS_SUITE_ENABLED === "true";
  const ids = (
    process.env.PROFESSIONAL_BUSINESS_SUITE_TEST_PROFESSIONAL_IDS || ""
  )
    .split(",")
    .map((s) => s.trim())
    .filter((s) => z.uuid().safeParse(s).success);
  if (!all && !ids.length) return { enabled: false, offered: 0 };
  const offered = await withPaymentWorker(
    async (db) =>
      (
        await db.query<{ offered: number }>(
          "SELECT beauty.prepare_waitlist_offers($1,$2::uuid[]) AS offered",
          [10, all ? null : ids],
        )
      ).rows[0].offered,
  );
  const rebooking = rebookingAutomationEnabled()
    ? await withPaymentWorker(async (db) => {
        await setRebookingDeliveryGate(db);
        return (
          await db.query<{ n: number }>(
            "SELECT beauty.prepare_rebooking_reminders($1,$2::uuid[]) AS n",
            [20, all ? null : ids],
          )
        ).rows[0].n;
      })
    : 0;
  return { enabled: true, offered, rebooking };
}
