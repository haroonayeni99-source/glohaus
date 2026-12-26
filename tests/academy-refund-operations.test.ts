import { afterAll, beforeAll, expect, it } from "vitest";
import { applyTestMigrations, createTestDatabase } from "./test-database";
const db = await createTestDatabase();
const trainer="00000000-0000-4000-8000-000000000021", learner="00000000-0000-4000-8000-000000000022", owner="00000000-0000-4000-8000-000000000023", course="00000000-0000-4000-8000-000000000024";
let booking:string;
async function run(actor:string,sql:string,values:unknown[]=[]) {
 return db.transaction(async tx=>{await tx.exec(actor==="worker"?"SET LOCAL ROLE beauty_payment_worker":"SET LOCAL ROLE beauty_app");await tx.query("SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true)",[actor,String(actor==="owner")]);return (await tx.query<{result:unknown}>(`SELECT beauty.${sql} AS result`,values)).rows[0].result;});
}
async function manage(actor:string,p:unknown){return run(actor,"academy_manage($1,false,false)",[JSON.stringify(p)]);}
beforeAll(async()=>{
 await applyTestMigrations(db);
 for(const [id,name] of [[trainer,"trainer"],[learner,"learner"],[owner,"owner"]]) await db.query("INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$3,$2)",[id,name,name+"@example.test"]);
 await db.query("INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",[owner]);
 await db.query("INSERT INTO beauty.professional_profiles(user_id) VALUES($1)",[trainer]);
 await db.query("INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id,charges_enabled) SELECT id,'acct_refundfixture',true FROM beauty.professional_profiles WHERE user_id=$1",[trainer]);
 await db.query("INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Trainer','Verified references','verified',now()+interval '30 days','academy-draft-1')",[trainer]);
 await db.query("INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Refund fixture','A supervised training session','Braiding','attendance',now()+interval '48 hours',now()+interval '50 hours','London',4,10000,'published')",[course,trainer]);
 booking=(await db.query<{id:string}>("INSERT INTO beauty.academy_bookings(course_id,trainer_id,learner_id,payment_option,source,agreement) VALUES($1,$2,$3,'full','platform','academy-draft-1') RETURNING id",[course,trainer,learner])).rows[0].id;
 await run("worker","academy_record_payment($1,'initial',10000,'cs_partial','pi_partial')",[booking]);
});
afterAll(()=>db.close());
it("reserves a partial refund once, records monotonic outcomes and releases only the net remainder",async()=>{
 const caseId=await manage("learner",{action:"case",id:booking,kind:"refund",reason:"Partial refund requested for training"});
 await manage("owner",{action:"resolve",id:caseId,status:"approved",reason:"Partial refund approved after review",refund_pence:4000});
 await expect(run("learner","academy_prepare_refunds($1)",[booking])).rejects.toThrow("FORBIDDEN");
 const first=await run("owner","academy_prepare_refunds($1)",[booking]) as {operations:{id:string;amount:number;recoveryPence:number}[]};
 expect(first.operations[0]).toMatchObject({amount:4000,recoveryPence:3000});
 const again=await run("owner","academy_prepare_refunds($1)",[booking]) as typeof first;
 expect(again.operations[0].id).toBe(first.operations[0].id);
 await run("worker","academy_refund_operation_result($1,'pi_partial','re_partial',4000,'pending')",[first.operations[0].id]);
 await run("worker","academy_refund_operation_result($1,'pi_partial','re_partial',4000,'succeeded')",[first.operations[0].id]);
 await run("worker","academy_refund_operation_result($1,'pi_partial','re_partial',4000,'pending')",[first.operations[0].id]);
 expect((await db.query("SELECT refunded_pence,provider_refunded_pence,settlement FROM beauty.academy_finance WHERE booking_id=$1",[booking])).rows[0]).toEqual({refunded_pence:4000,provider_refunded_pence:3000,settlement:"held"});
 await db.query("UPDATE beauty.academy_courses SET starts_at=now()-interval '27 hours',ends_at=now()-interval '25 hours' WHERE id=$1",[course]);
 await db.query("UPDATE beauty.academy_bookings SET status='completed',attendance='attended',completion_evidence='Verified training evidence' WHERE id=$1",[booking]);
 expect(await run("owner","academy_settlement($1,'payout')",[booking])).toMatchObject({amount:4500});
 expect(await run("worker","academy_release_plan($1)",[booking])).toMatchObject({amount:4500,receipts:[{intent:"pi_partial",amount:10000,refundedPence:4000}]});
 await run("worker","academy_transfer_result($1,'tr_remainder','acct_refundfixture',4500)",[booking]);
});
it("accepts a later complaint after transfer and finishes a refund even when provider recovery fails",async()=>{
 const caseId=await manage("learner",{action:"case",id:booking,kind:"refund",reason:"Later eligible refund of remaining amount"});
 await manage("owner",{action:"resolve",id:caseId,status:"approved",reason:"Remaining refund approved"});
 const plan=await run("owner","academy_prepare_refunds($1)",[booking]) as {operations:{id:string;amount:number;recoveryPence:number;transferId:string;needsRecovery:boolean}[]};
 expect(plan.operations[0]).toMatchObject({amount:6000,recoveryPence:4500,transferId:"tr_remainder",needsRecovery:true});
 await run("worker","academy_refund_recovery($1,'shortfall',4500,NULL)",[plan.operations[0].id]);
 await run("worker","academy_refund_operation_result($1,'pi_partial','re_remainder',6000,'succeeded')",[plan.operations[0].id]);
 expect((await db.query("SELECT refunded_pence,provider_refunded_pence,settlement FROM beauty.academy_finance WHERE booking_id=$1",[booking])).rows[0]).toEqual({refunded_pence:10000,provider_refunded_pence:7500,settlement:"refunded"});
 await expect(run("owner","academy_settlement($1,'payout')",[booking])).rejects.toThrow("INVALID_TRANSITION");
});

it("requires a new Owner review after confirmed failure and rejects delayed pending regressions",async()=>{
 const newBooking=(await db.query<{id:string}>("INSERT INTO beauty.academy_bookings(course_id,trainer_id,learner_id,payment_option,source,agreement) VALUES($1,$2,$3,'full','platform','academy-draft-1') RETURNING id",[course,trainer,learner])).rows[0].id;
 await run("worker","academy_record_payment($1,'initial',10000,'cs_failed','pi_failed')",[newBooking]);
 const caseId=await manage("learner",{action:"case",id:newBooking,kind:"refund",reason:"Review refundable training payment"});
 await manage("owner",{action:"resolve",id:caseId,status:"approved",reason:"Refund approved after review"});
 const plan=await run("owner","academy_prepare_refunds($1)",[newBooking]) as {operations:{id:string}[]};
 await expect(manage("owner",{action:"reopenRefund",id:caseId,reason:"Outcome is not yet confirmed"})).rejects.toThrow("INVALID_TRANSITION");
 await run("worker","academy_refund_operation_result($1,'pi_failed','re_failed',10000,'failed')",[plan.operations[0].id]);
 await run("worker","academy_refund_operation_result($1,'pi_failed','re_failed',10000,'pending')",[plan.operations[0].id]);
 expect((await db.query("SELECT status FROM beauty.academy_refund_operations WHERE id=$1",[plan.operations[0].id])).rows[0]).toEqual({status:"failed"});
 await expect(manage("learner",{action:"reopenRefund",id:caseId,reason:"Customer cannot authorise a new refund"})).rejects.toThrow("FORBIDDEN");
 await manage("owner",{action:"reopenRefund",id:caseId,reason:"Processor definitively failed; review complete"});
 await manage("owner",{action:"resolve",id:caseId,status:"approved",reason:"Reapproved after failure review"});
 const retry=await run("owner","academy_prepare_refunds($1)",[newBooking]) as {operations:{id:string}[]};
 expect(retry.operations[0].id).not.toBe(plan.operations[0].id);
});
