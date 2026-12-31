import {test} from 'node:test';import assert from 'node:assert/strict';
import {isolatedPostgres} from './isolated-postgres.mjs';
test('production-version disposable database is network isolated with schedules disabled',{skip:process.env.RECOVERY_RESTORE_IMAGE_FIXTURE!=='true',timeout:420000},async()=>{
 const db=await isolatedPostgres();
 try{
  db.query('create schema extensions; create extension pgcrypto with schema extensions; create extension "uuid-ossp" with schema extensions; create extension pg_stat_statements with schema extensions; create extension pg_cron; create extension supabase_vault;');
  assert.equal(db.query("select count(*) from pg_extension where extname in ('pgcrypto','uuid-ossp','pg_stat_statements','pg_cron','supabase_vault');"),'5');
  db.query("create table public.recovery_fixture(id int primary key,body text); insert into public.recovery_fixture values(1,'synthetic isolated record');");
  assert.equal(db.query("select body='synthetic isolated record' from public.recovery_fixture where id=1;"),'t');
  assert.equal(db.query("select current_setting('cron.launch_active_jobs');"),'off');
 }finally{db.close();}
});
