import type Stripe from "stripe";
import { expect, it, vi } from "vitest";
import { executeApprovedRefund } from "@/modules/marketplace-payments/refunds";
const now = Date.parse("2027-01-01T12:00:00Z");
const plan = { id: "operation-one", intent: "pi_test", amount: 4000, approvedAt: new Date(now).toISOString(), transferId: "tr_test", recoveryPence: 3000, needsRecovery: true };
function fixture() {
 const reversal = vi.fn().mockResolvedValue({id:"trr_test",amount:3000,transfer:"tr_test"});
 const refund = vi.fn().mockResolvedValue({id:"re_test",amount:4000,currency:"gbp",payment_intent:"pi_test",status:"pending"});
 return { client:{transfers:{createReversal:reversal},refunds:{create:refund}} as unknown as Stripe,reversal,refund,records:{recovery:vi.fn(),refund:vi.fn()} };
}
it("initiates the original-method refund despite a confirmed provider recovery failure", async () => {
 const f=fixture();f.reversal.mockRejectedValue({type:"StripeInvalidRequestError",statusCode:400,code:"balance_insufficient"});
 await executeApprovedRefund(f.client,plan,f.records,now);
 expect(f.records.recovery).toHaveBeenCalledWith({status:"shortfall",amount:3000,reversalId:null});
 expect(f.refund).toHaveBeenCalledWith(expect.objectContaining({payment_intent:"pi_test",amount:4000}),{idempotencyKey:"glohaus-refund-operation-operation-one"});
});
it("records unknown recovery after a timeout and keeps refund retries on the same durable key", async () => {
 const f=fixture();f.reversal.mockRejectedValue(new Error("timeout"));
 await executeApprovedRefund(f.client,plan,f.records,now);
 await executeApprovedRefund(f.client,plan,f.records,now+1000);
 expect(f.records.recovery).toHaveBeenCalledWith({status:"unknown",amount:3000,reversalId:null});
 expect(f.refund.mock.calls[0][1]).toEqual(f.refund.mock.calls[1][1]);
});
it("blocks blind retries after Stripe's idempotency retention safety window", async () => {
 const f=fixture();await expect(executeApprovedRefund(f.client,plan,f.records,now+23*3600000)).rejects.toThrow("REFUND_RECONCILIATION_REQUIRED");
 expect(f.refund).not.toHaveBeenCalled();expect(f.reversal).not.toHaveBeenCalled();
});
it("validates the returned refund before recording its outcome", async () => {
 const f=fixture();f.refund.mockResolvedValue({amount:9000,currency:"gbp",payment_intent:"pi_test"});
 await expect(executeApprovedRefund(f.client,plan,f.records,now)).rejects.toThrow("REFUND_MISMATCH");expect(f.records.refund).not.toHaveBeenCalled();
});
