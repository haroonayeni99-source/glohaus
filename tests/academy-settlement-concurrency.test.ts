import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { Pool, type PoolClient } from "pg";
import { createTestDatabase, applyTestMigrations } from "./test-database";

describe.skipIf(process.env.GLOHAUS_NATIVE_DATABASE !== "1")("native Academy complaint/release ordering", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>, pool: Pool;
  const trainer=crypto.randomUUID(),learner=crypto.randomUUID(),owner=crypto.randomUUID();
  beforeAll(async()=>{
    db=await createTestDatabase();await applyTestMigrations(db);
    pool=new Pool({host:"127.0.0.1",port:5433,database:"glohaus_seller_validation",user:"postgres",password:"local-ci-fixture",max:5});
    for(const [id,name] of [[trainer,"trainer"],[learner,"learner"],[owner,"owner"]])await db.query("INSERT INTO beauty.users(id,auth_id,email,display_name) VALUES($1,$2,$3,$2)",[id,name,name+"@example.test"]);
    await db.query("INSERT INTO beauty.user_roles(user_id,role) VALUES($1,'owner')",[owner]);
    await db.query("INSERT INTO beauty.professional_profiles(user_id) VALUES($1)",[trainer]);
    await db.query("INSERT INTO beauty.professional_payment_accounts(professional_id,stripe_account_id,charges_enabled) SELECT id,'acct_concurrency_fixture',true FROM beauty.professional_profiles WHERE user_id=$1",[trainer]);
    await db.query("INSERT INTO beauty.academy_trainers(user_id,kind,name,evidence,status,verified_until,agreement) VALUES($1,'trainer','Trainer','Verified fixture','verified',now()+interval '30 days','academy-draft-1')",[trainer]);
  });
  afterAll(async()=>{await pool?.end();await db?.close();});
  async function client(actor:string,name:string){const c=await pool.connect();await c.query("BEGIN");await c.query("SET LOCAL ROLE "+(actor==="worker"?"beauty_payment_worker":"beauty_app"));await c.query("SELECT set_config('app.auth_id',$1,true),set_config('app.admin_verified',$2,true),set_config('application_name',$3,true)",[actor,String(actor==="owner"),name]);return c;}
  async function prepared(){
    const course=crypto.randomUUID();
    await db.query("INSERT INTO beauty.academy_courses(id,trainer_id,title,description,category,qualification,starts_at,ends_at,venue,capacity,price_pence,status) VALUES($1,$2,'Race fixture','Verified practical training','Braiding','attendance',now()+interval '48 hours',now()+interval '50 hours','London',4,10000,'published')",[course,trainer]);
    const booking=(await db.query<{id:string}>("INSERT INTO beauty.academy_bookings(course_id,trainer_id,learner_id,payment_option,source,agreement) VALUES($1,$2,$3,'full','platform','academy-draft-1') RETURNING id",[course,trainer,learner])).rows[0].id;
    const w=await client("worker","fixture-capture");await w.query("SELECT beauty.academy_record_payment($1,'initial',10000,$2,$3)",[booking,"cs_"+booking,"pi_"+booking]);await w.query("COMMIT");w.release();
    await db.query("UPDATE beauty.academy_courses SET starts_at=now()-interval '27 hours',ends_at=now()-interval '25 hours' WHERE id=$1",[course]);
    await db.query("UPDATE beauty.academy_bookings SET status='completed',attendance='attended',completion_evidence='Verified completion' WHERE id=$1",[booking]);
    const a=await client("owner","fixture-approval");await a.query("SELECT beauty.academy_settlement($1,'payout')",[booking]);await a.query("COMMIT");a.release();return booking;
  }
  async function waitForLock(name:string){for(let n=0;n<40;n++){const r=await db.query<{waiting:boolean}>("SELECT EXISTS(SELECT FROM pg_stat_activity WHERE application_name=$1 AND wait_event_type='Lock') AS waiting",[name]);if(r.rows[0].waiting)return;await new Promise(r=>setTimeout(r,25));}throw new Error("Expected native row-lock wait");}
  async function close(c:PoolClient){await c.query("ROLLBACK");c.release();}
  it("denies a release after a complaint acquired the booking lock first",async()=>{
    const booking=await prepared(),complaint=await client("learner","complaint-first"),release=await client("worker","release-second");
    try{
      await complaint.query("SELECT beauty.academy_manage($1,false,false)",[JSON.stringify({action:"case",id:booking,kind:"dispute",reason:"Issue submitted just before release"})]);
      const pending=release.query("SELECT beauty.academy_release_plan($1)",[booking]).then(()=>({blocked:false}),()=>({blocked:true}));
      await waitForLock("release-second");await complaint.query("COMMIT");expect(await pending).toEqual({blocked:true});
      expect((await db.query("SELECT settlement,transfer_id FROM beauty.academy_finance WHERE booking_id=$1",[booking])).rows[0]).toEqual({settlement:"review",transfer_id:null});
    }finally{await close(complaint);await close(release);}
  });
  it("records a complaint arriving after transfer authorisation as a recovery case",async()=>{
    const booking=await prepared(),release=await client("worker","release-first"),complaint=await client("learner","complaint-second");
    try{
      await release.query("SELECT beauty.academy_release_plan($1)",[booking]);
      const pending=complaint.query("SELECT beauty.academy_manage($1,false,false)",[JSON.stringify({action:"case",id:booking,kind:"dispute",reason:"Issue arrived after release locked the record"})]);
      await waitForLock("complaint-second");
      // This is a database-boundary simulation, never a Stripe transaction.
      await release.query("SELECT beauty.academy_transfer_result($1,$2,'acct_concurrency_fixture',7500)",[booking,"tr_fixture_"+booking]);
      await release.query("COMMIT");await pending;await complaint.query("COMMIT");
      expect((await db.query("SELECT settlement,transfer_id FROM beauty.academy_finance WHERE booking_id=$1",[booking])).rows[0]).toEqual({settlement:"review",transfer_id:"tr_fixture_"+booking});
    }finally{await close(release);await close(complaint);}
  });
});
