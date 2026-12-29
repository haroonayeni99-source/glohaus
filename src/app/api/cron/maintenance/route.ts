import { reconcileAcademy } from "@/modules/academy/reconciliation";
import { academyProcessor, academyPaymentsReady } from "@/modules/academy/payments";
import { retryBookingProviderCosts } from "@/modules/commission/provider-cost";
import { timingSafeEqual } from "node:crypto";
import { withPaymentWorker } from "@/modules/payments/worker";

export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret || ""}`);
  return Boolean(
    secret &&
    actual.length === expected.length &&
    timingSafeEqual(actual, expected),
  );
}

export async function GET(request: Request) {
  if (!authorized(request))
    return new Response("Unauthorized", { status: 401 });

  try {
    const result = await withPaymentWorker(async (db) => {
      const row = await db.query<{ result: Record<string, number> }>(
        "SELECT beauty.run_scheduled_maintenance() AS result",
      );
      return row.rows[0]?.result ?? {};
    });

    const activity = await withPaymentWorker(async (db) => (await db.query<{ data: { alerts: number } }>("SELECT beauty.run_professional_activity_monitor() AS data")).rows[0].data);

    const providerCosts = await retryBookingProviderCosts();
    if(academyPaymentsReady()) {
      await withPaymentWorker(db=>db.query("SELECT beauty.academy_reminders(), beauty.academy_completion_review()")).catch(()=>console.error("Academy reminder delivery pending"));
      const targets=await withPaymentWorker(async db=>(await db.query<{id:string}>("SELECT beauty.academy_reconciliation_targets() AS id")).rows);
      if(targets[0])await reconcileAcademy(academyProcessor(),targets[0].id).catch(()=>console.error("Academy reconciliation requires review"));
    }
    const preparation = await withPaymentWorker(async (db) => (await db.query<{ data: Record<string,number> }>("SELECT beauty.purge_booking_preparation() AS data")).rows[0].data);

    await withPaymentWorker((db) =>
      db.query("SELECT beauty.record_backend_job_run($1,$2,$3::jsonb)", [
        "maintenance",
        true,
        JSON.stringify(result),
      ]),
    ).catch((error) => {
      console.error("Failed to record maintenance worker health", error);
    });

    return Response.json(
      { ...result, providerCosts, preparation, activity },
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch {
    console.error("Scheduled maintenance worker failed");
    await withPaymentWorker((db) =>
      db.query("SELECT beauty.record_backend_job_run($1,$2,$3::jsonb)", [
        "maintenance",
        false,
        JSON.stringify({ code: "WORKER_FAILED" }),
      ]),
    ).catch((error) => {
      console.error(
        "Failed to record maintenance worker failure health",
        error,
      );
    });
    return new Response("Retry later", { status: 503 });
  }
}
