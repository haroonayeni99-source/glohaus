import {test} from 'node:test';import assert from 'node:assert/strict';
import {isolatedPostgres} from './isolated-postgres.mjs';
import {rowInventory,assertRowInventory,sequenceInventory,rolesSql,membershipsSql} from './snapshot.mjs';
import {assertSequenceWindow,sequenceHighWaterSql} from './sequence-window.mjs';
import {prepareRoleRestore} from './role-bootstrap.mjs';
import {extensionsSql} from './extension-restore.mjs';
test('production-version disposable database is network isolated with schedules disabled',{skip:process.env.RECOVERY_RESTORE_IMAGE_FIXTURE!=='true',timeout:420000},async()=>{
 const db=await isolatedPostgres();let target;
 try{
  db.query('CREATE ROLE fixture_extension_owner SUPERUSER NOLOGIN; SET SESSION AUTHORIZATION fixture_extension_owner; create schema extensions; create schema vault; create extension pgcrypto with schema extensions; create extension "uuid-ossp" with schema extensions; create extension pg_stat_statements with schema extensions; create extension pg_cron with schema pg_catalog; create extension supabase_vault with schema vault; RESET SESSION AUTHORIZATION;');
  db.query('ALTER ROLE fixture_extension_owner NOSUPERUSER;');
  assert.equal(db.query("select count(*) from pg_extension where extname in ('pgcrypto','uuid-ossp','pg_stat_statements','pg_cron','supabase_vault');"),'5');
  db.query("create table public.recovery_fixture(id int primary key,body text); insert into public.recovery_fixture values(1,'synthetic isolated record');");
  db.query('create table public.recovery_float_fixture(id int primary key,coordinate double precision); insert into public.recovery_float_fixture values(1,1.2345678901234561),(2,1.2345678901234569);');
  assert.equal(db.query("select body='synthetic isolated record' from public.recovery_fixture where id=1;"),'t');
  assert.equal(db.query("select current_setting('cron.launch_active_jobs');"),'off');
  db.query("create role fixture_account nologin; alter table public.recovery_fixture enable row level security; grant select on public.recovery_fixture to fixture_account;");
  db.query('GRANT pg_monitor TO fixture_account GRANTED BY supabase_admin;');
  assert.equal(db.query('select rolname from pg_roles where oid=10;'),'supabase_admin');
  db.query("create sequence public.recovery_fixture_sequence start 7; select nextval('public.recovery_fixture_sequence');");
  const sourceQuery=async sql=>JSON.parse(db.query(`select coalesce(json_agg(q),'[]'::json)::text from (${sql}) q;`));
  const expectedRows=await rowInventory(sourceQuery),expectedSequences=await sequenceInventory(sourceQuery);
  const roundedQuery=async sql=>JSON.parse(db.query(`set extra_float_digits=0; select coalesce(json_agg(q),'[]'::json)::text from (${sql}) q;`));
  const roundedRows=await rowInventory(roundedQuery);
  assert.throws(()=>assertRowInventory(roundedRows,expectedRows),error=>error.category==='TABLE_CONTENT');
  const expectedRoles=await sourceQuery(rolesSql),expectedMemberships=await sourceQuery(membershipsSql);
  const expectedExtensions=await sourceQuery(extensionsSql);
  db.query("select nextval('public.recovery_fixture_sequence');");
  const archive=db.dump();assert.equal(archive.subarray(0,5).toString(),'PGDMP');
  db.query("select nextval('public.recovery_fixture_sequence');");
  const highWater=await sequenceInventory(sourceQuery);
  assertSequenceWindow(expectedSequences,expectedSequences,highWater);
  db.query('delete from public.recovery_fixture;');
  // Synthetic dump only: the source fixture's control role already exists at
  // the target. Production preflight refuses that reserved role entirely.
  const fixtureRoles=db.dumpRoles().toString().split(/\r?\n/).filter(line=>!line.includes('recovery_restore_admin')).join('\n');
  target=await isolatedPostgres({diagnostic:text=>console.error("Synthetic fixture restore diagnostic: "+text.toString())});
  target.query(prepareRoleRestore(fixtureRoles));target.restore(archive,expectedExtensions,expectedRoles);
  assert.equal(target.query('select count(distinct coordinate) from public.recovery_float_fixture;'),'2');
  assert.equal(target.query("select body='synthetic isolated record' from public.recovery_fixture where id=1;"),'t');
  assert.equal(target.query("select relrowsecurity and has_table_privilege('fixture_account',oid,'SELECT') from pg_class where oid='public.recovery_fixture'::regclass;"),'t');
  assert.equal(target.query("select current_setting('cron.launch_active_jobs');"),'off');
  const restoredQuery=async sql=>JSON.parse(target.query(`select coalesce(json_agg(q),'[]'::json)::text from (${sql}) q;`));
  assert.deepEqual(await rowInventory(restoredQuery),expectedRows);
  assertSequenceWindow(expectedSequences,await sequenceInventory(restoredQuery),highWater);
  target.query(sequenceHighWaterSql(highWater));
  assert.deepEqual(await sequenceInventory(restoredQuery),highWater);
  assert.equal(target.query("select nextval('public.recovery_fixture_sequence');"),'10');
  assert.deepEqual(await restoredQuery(rolesSql),expectedRoles);
  assert.deepEqual(await restoredQuery(membershipsSql),expectedMemberships);
 }finally{try{if(target)target.close();}finally{db.close();}}
});
