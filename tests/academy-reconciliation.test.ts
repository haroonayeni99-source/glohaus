import { expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { reconcileAcademy } from "@/modules/academy/reconciliation";
const query=vi.hoisted(()=>vi.fn());
vi.mock("@/modules/payments/worker",()=>({withPaymentWorker:async(fn:(db:{query:typeof query})=>unknown)=>fn({query})}));
it("recovers processor receipts and an unknown refund from canonical records without new money movement",async()=>{
 query.mockReset().mockImplementation(async(sql:string)=>({rows:sql.includes("reconciliation_plan")?[{plan:{destination:null,transferAmount:null,transferId:null,receipts:[{intent:"pi_test",amount:10000}],operations:[{id:"op_test",intent:"pi_test",amount:4000,refundId:null,recoveryStatus:null,recoveryPence:3000}]}}]:[]}));
 const create=vi.fn();
 const client={paymentIntents:{retrieve:vi.fn().mockResolvedValue({latest_charge:{id:"ch_test",livemode:false,currency:"gbp",paid:true,captured:true,amount:10000,balance_transaction:{id:"txn_test",currency:"gbp",status:"available",fee:200,available_on:1800000000}}})},refunds:{create,list:vi.fn().mockResolvedValue({data:[{id:"re_test",payment_intent:"pi_test",amount:4000,currency:"gbp",status:"succeeded",metadata:{glohaus_refund_operation:"op_test"}}],has_more:false})},transfers:{create}} as unknown as Stripe;
 await reconcileAcademy(client,"booking");
 expect(query).toHaveBeenCalledWith(expect.stringContaining("receipt_processor_result"),expect.arrayContaining(["pi_test","ch_test","txn_test",10000,200,"available"]));
 expect(query).toHaveBeenCalledWith(expect.stringContaining("refund_operation_result"),["op_test","pi_test","re_test",4000,"succeeded"]);
 expect(create).not.toHaveBeenCalled();
});
it("keeps an ambiguous transfer under review without choosing one or creating another",async()=>{
 query.mockReset().mockResolvedValue({rows:[{plan:{destination:"acct_test",transferAmount:7500,transferId:null,receipts:[],operations:[]}}]});
 const transfer={id:"tr_test",amount:7500,currency:"gbp",destination:"acct_test",livemode:false,metadata:{academy_booking:"booking"}};
 const create=vi.fn();const client={transfers:{list:vi.fn().mockResolvedValue({data:[transfer,{...transfer,id:"tr_duplicate"}],has_more:false}),create}} as unknown as Stripe;
 await expect(reconcileAcademy(client,"booking")).rejects.toThrow("TRANSFER_RECONCILIATION_REVIEW");
 expect(create).not.toHaveBeenCalled();expect(query).toHaveBeenCalledTimes(1);
});
