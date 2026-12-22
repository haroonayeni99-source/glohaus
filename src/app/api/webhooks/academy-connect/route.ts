import { academyProcessor } from "@/modules/academy/payments";
import { attributeAcademyPayout } from "@/modules/academy/bank-attribution";
import { apiError, json } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const client = academyProcessor();
    const secret = process.env.ACADEMY_STRIPE_TEST_CONNECT_WEBHOOK_SECRET;
    const signature = request.headers.get("stripe-signature");
    if (!secret) return new Response(null, { status: 503 });
    if (!signature) return new Response(null, { status: 400 });
    let event;
    try {
      event = client.webhooks.constructEvent(
        await request.text(),
        signature,
        secret,
      );
    } catch {
      return new Response(null, { status: 400 });
    }
    if (event.livemode || !event.account)
      return new Response(null, { status: 403 });
    if (
      [
        "payout.paid",
        "payout.failed",
        "payout.canceled",
        "payout.updated",
        "payout.created",
      ].includes(event.type)
    ) {
      const payout = event.data.object as { id: string };
      await attributeAcademyPayout(client, event.account, payout.id);
    }
    return json({ received: true });
  } catch (error) {
    return apiError(error);
  }
}
