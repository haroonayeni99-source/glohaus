import "server-only";
import type Stripe from "stripe";
import { withPaymentWorker } from "@/modules/payments/worker";
const ref = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : value?.id;
type Plan = { bookingId: string; transferId: string; amount: number };
/** Attribution only. Never creates a payout or changes its schedule. Canonical
 * reads make delayed events harmless, including a bank failure after payout.paid. */
export async function attributeAcademyPayout(
  client: Stripe,
  account: string,
  payoutId: string,
) {
  const plans = await withPaymentWorker(
    async (db) =>
      (
        await db.query<{ data: Plan[] }>(
          "SELECT beauty.academy_bank_plan($1) AS data",
          [account],
        )
      ).rows[0].data,
  );
  if (!plans.length) return;
  const payout = await client.payouts.retrieve(
    payoutId,
    {},
    { stripeAccount: account },
  );
  if (
    payout.livemode ||
    payout.currency !== "gbp" ||
    payout.method !== "standard"
  )
    throw Error("BANK_PAYOUT_MISMATCH");
  const members = new Map<string, number>();
  if (payout.automatic) {
    let cursor: string | undefined;
    for (let page = 0; ; page++) {
      const rows = await client.balanceTransactions.list(
        {
          payout: payout.id,
          limit: 100,
          ...(cursor ? { starting_after: cursor } : {}),
        },
        { stripeAccount: account },
      );
      for (const row of rows.data) {
        const source = ref(row.source);
        if (source && row.currency === "gbp" && row.net > 0) {
          if (members.has(source)) throw Error("BANK_MEMBERSHIP_REVIEW");
          members.set(source, row.net);
        }
      }
      if (!rows.has_more) break;
      if (page >= 9 || !rows.data.length) throw Error("BANK_MEMBERSHIP_REVIEW");
      cursor = rows.data.at(-1)!.id;
    }
  }
  for (const plan of plans) {
    const transfer = await client.transfers.retrieve(plan.transferId);
    if (
      transfer.livemode ||
      transfer.currency !== "gbp" ||
      ref(transfer.destination) !== account ||
      transfer.metadata?.academy_booking !== plan.bookingId ||
      transfer.amount !== plan.amount
    )
      throw Error("BANK_TRANSFER_MISMATCH");
    const destinationPayment = ref(transfer.destination_payment);
    const attributed = payout.automatic
      ? !!destinationPayment && members.get(destinationPayment) === plan.amount
      : payout.metadata?.academy_booking === plan.bookingId &&
        payout.metadata?.academy_transfer === plan.transferId &&
        payout.amount === plan.amount;
    if (!attributed) continue;
    await withPaymentWorker((db) =>
      db.query("SELECT beauty.academy_bank_result($1,$2,$3,$4,$5,$6)", [
        plan.bookingId,
        account,
        plan.transferId,
        payout.id,
        payout.status,
        payout.automatic ? "automatic_membership" : "tagged_manual",
      ]),
    );
  }
}
