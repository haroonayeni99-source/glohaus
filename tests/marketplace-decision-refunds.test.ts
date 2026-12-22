import { expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { refundDecision } from "@/modules/marketplace-payments/decision-refunds";
const decision={id:'decision',amountPence:1200,paymentIntentId:'pi_example',status:'queued'};
it.each(['service','product'] as const)('preserves %s routing and durable keys',async source=>{
 const field=source==='product'?'product_order_refund_id':'refund_decision_id';
 const create=vi.fn().mockResolvedValue({id:'re_example',amount:1200,payment_intent:'pi_example',currency:'gbp',metadata:{[field]:'decision'}});
 await refundDecision({refunds:{create}} as unknown as Stripe,source,decision);
 expect(create).toHaveBeenCalledWith({payment_intent:'pi_example',amount:1200,metadata:{[field]:'decision'}},{idempotencyKey:source==='product'?'glohaus-product-refund-decision':'glohaus-refund-decision'});
});
it.each([{currency:'usd'},{amount:1},{payment_intent:'pi_other'},{metadata:{refund_decision_id:'other'}}])('rejects mismatched processor results before ledger recording',async wrong=>{
 const create=vi.fn().mockResolvedValue({id:'re_example',amount:1200,payment_intent:'pi_example',currency:'gbp',metadata:{refund_decision_id:'decision'},...wrong});
 await expect(refundDecision({refunds:{create}} as unknown as Stripe,'service',decision)).rejects.toThrow('REFUND_MISMATCH');
});
it('rejects unapproved decisions without contacting Stripe',async()=>{
 const create=vi.fn();await expect(refundDecision({refunds:{create}} as unknown as Stripe,'service',{...decision,status:'pending'})).rejects.toThrow('INVALID_REFUND_DECISION');expect(create).not.toHaveBeenCalled();
});
