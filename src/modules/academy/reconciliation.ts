import "server-only";
import type Stripe from "stripe";
import { withPaymentWorker } from "@/modules/payments/worker";
type Plan = { receipts: {intent:string;amount:number}[] | null; destination: string | null; transferAmount: number | null; transferId: string | null; operations: { id: string; intent: string; amount: number; refundId: string | null; recoveryStatus: string | null; recoveryPence: number }[] };
const ref = (value: string | {id:string} | null) => typeof value === "string" ? value : value?.id;
/** Read canonical processor records after uncertain responses. This never creates
 * a transfer, refund, reversal or bank payout, including after key expiry. */
export async function reconcileAcademy(client: Stripe, booking: string) {
  const plan = await withPaymentWorker(async db => (await db.query<{plan:Plan}>("SELECT beauty.academy_reconciliation_plan($1) AS plan",[booking])).rows[0].plan);
  if (!plan) return;
  for (const receipt of plan.receipts ?? []) {
    const intent = await client.paymentIntents.retrieve(receipt.intent, {expand:["latest_charge.balance_transaction"]});
    const charge = intent.latest_charge;
    if (!charge || typeof charge === "string" || charge.livemode || charge.currency !== "gbp" || !charge.paid || !charge.captured || charge.amount !== receipt.amount) throw new Error("PROCESSOR_RECEIPT_MISMATCH");
    const balance = charge.balance_transaction;
    if (balance && typeof balance !== "string" && balance.currency === "gbp" && ["pending", "available"].includes(balance.status))
      await withPaymentWorker(db=>db.query("SELECT beauty.academy_receipt_processor_result($1,$2,$3,$4,$5,$6,$7)",[receipt.intent,charge.id,balance.id,charge.amount,balance.fee,new Date(balance.available_on*1000).toISOString(),balance.status]));
  }
  let transferId = plan.transferId;
  if (!transferId && plan.destination && plan.transferAmount) {
    const transfers = await client.transfers.list({transfer_group:"academy_"+booking,limit:100});
    const matches = transfers.data.filter(t => !t.livemode && t.currency === "gbp" && t.amount === plan.transferAmount && ref(t.destination) === plan.destination && t.metadata.academy_booking === booking);
    if (transfers.has_more || matches.length > 1) throw new Error("TRANSFER_RECONCILIATION_REVIEW");
    if (matches.length === 1) {
      transferId=matches[0].id;
      await withPaymentWorker(db=>db.query("SELECT beauty.academy_transfer_result($1,$2,$3,$4)",[booking,transferId,plan.destination,plan.transferAmount]));
    }
  }
  for (const op of plan.operations) {
    let refund: Stripe.Refund | undefined;
    if (op.refundId) refund=await client.refunds.retrieve(op.refundId);
    else {
      const refunds=await client.refunds.list({payment_intent:op.intent,limit:100});
      const matches=refunds.data.filter(r=>r.metadata?.glohaus_refund_operation===op.id);
      if(refunds.has_more || matches.length>1) throw new Error("REFUND_RECONCILIATION_REVIEW");
      refund=matches[0];
    }
    if(refund) {
      if(refund.metadata?.glohaus_refund_operation!==op.id || ref(refund.payment_intent)!==op.intent || refund.currency!=="gbp" || refund.amount!==op.amount)throw new Error("REFUND_MISMATCH");
      await withPaymentWorker(db=>db.query("SELECT beauty.academy_refund_operation_result($1,$2,$3,$4,$5)",[op.id,op.intent,refund.id,refund.amount,refund.status]));
    }
    if(transferId && op.recoveryStatus==="unknown") {
      const reversals=await client.transfers.listReversals(transferId,{limit:100});
      const matches=reversals.data.filter(r=>r.metadata?.glohaus_refund_operation===op.id && r.amount===op.recoveryPence);
      if(reversals.has_more || matches.length>1)throw new Error("RECOVERY_RECONCILIATION_REVIEW");
      if(matches.length===1)await withPaymentWorker(db=>db.query("SELECT beauty.academy_refund_recovery($1,'recovered',$2,$3)",[op.id,op.recoveryPence,matches[0].id]));
    }
  }
}
