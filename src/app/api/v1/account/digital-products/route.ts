import { withAccount } from "@/lib/api-account";
import { apiError, json } from "@/lib/http";
import { assertDigitalDeliveryReady } from "@/modules/shop/digital";
export async function GET() {
  try {
    assertDigitalDeliveryReady();
    return json(
      await withAccount(
        "customer",
        async (db) =>
          (
            await db.query<{ data: unknown }>(
              "SELECT beauty.my_digital_deliveries() AS data",
            )
          ).rows[0].data,
      ),
    );
  } catch (e) {
    return apiError(e);
  }
}
