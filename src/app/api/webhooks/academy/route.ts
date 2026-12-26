import { academyProcessor, academyEvent } from "@/modules/academy/payments";
import { apiError, json } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const client = academyProcessor();
    const signature = request.headers.get("stripe-signature");
    if (!signature) return new Response(null, { status: 400 });
    let event;
    try {
      event = client.webhooks.constructEvent(
        await request.text(),
        signature,
        process.env.ACADEMY_STRIPE_TEST_WEBHOOK_SECRET!,
      );
    } catch {
      return new Response(null, { status: 400 });
    }
    await academyEvent(client, event);
    return json({ received: true });
  } catch (error) {
    return apiError(error);
  }
}
