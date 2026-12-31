import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Client} from 'pg';
const connectionString=process.env.RECOVERY_FIXTURE_DATABASE_URL;
test('native recovery grants, custody guard, quota and rollback',{skip:!connectionString},async()=>{
 const url=new URL(connectionString);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
 assert.equal(url.pathname,'/glohaus_recovery_fixture');
 const db=new Client({connectionString});await db.connect();
 try{
  // Synthetic Vault adapter: tests SQL boundaries, NOT provider encryption.
  await db.query(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE ROLE beauty_app;
   CREATE SCHEMA vault;CREATE TABLE vault.secrets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),decrypted_secret text);
   CREATE VIEW vault.decrypted_secrets AS SELECT * FROM vault.secrets;
   CREATE FUNCTION vault.create_secret(new_secret text,new_name text,new_description text) RETURNS uuid LANGUAGE SQL AS $$
    INSERT INTO vault.secrets(decrypted_secret) VALUES(new_secret) RETURNING id $$;`);
  await db.query('BEGIN');await db.query(await readFile(new URL('./qa-bootstrap.sql',import.meta.url),'utf8'));
  const call=(operation,request)=>db.query('SELECT public.glohaus_recovery_control($1,$2) AS result',[operation,request]);
  const fails=async(operation,request,error)=>{await db.query('SAVEPOINT refusal');await assert.rejects(call(operation,request),error);await db.query('ROLLBACK TO SAVEPOINT refusal');};
  await fails('status',{job:'123-1'},/FORBIDDEN/);
  await db.query("SELECT set_config('request.jwt.claims','{\"role\":\"service_role\"}',true)");
  await call('key-install',{job:'123-1',privateKey:'-----BEGIN PGP PRIVATE KEY BLOCK-----\nSynthetic fixture only',publicKey:'-----BEGIN PGP PUBLIC KEY BLOCK-----\nSynthetic fixture only',fingerprint:'A'.repeat(40)});
  await fails('key-read',{job:'123-1'},/INDEPENDENT_CUSTODY_NOT_VERIFIED/);
  await fails('key-install',{job:'123-1'},/KEY_ALREADY_INSTALLED/);
  await db.query('UPDATE glohaus_recovery.custody SET independent_custody_verified=true');
  assert.match((await call('key-read',{job:'123-1'})).rows[0].result.privateKey,/Synthetic fixture only/);
  for(let job=1;job<=3;job++)for(let part=0;part<10;part++)await call('upload',{job:job+'-1',part});
  await call('upload',{job:'1-1',part:0});
  await fails('upload',{job:'4-1',part:0},/QUOTA_LIMIT/);
  await fails('download',{job:'999-1',part:0},/PART_NOT_RESERVED/);
  assert.equal((await call('status',{job:'123-1'})).rows[0].result.reserved_parts,30);
  await db.query('SAVEPOINT denied');await db.query('SET LOCAL ROLE beauty_app');
  await assert.rejects(db.query('SELECT * FROM glohaus_recovery.custody'),/permission denied/);
  await db.query('ROLLBACK TO SAVEPOINT denied');
  await db.query('SAVEPOINT denied_rpc');await db.query('SET LOCAL ROLE authenticated');
  await assert.rejects(call('status',{job:'123-1'}),/permission denied/);
  await db.query('ROLLBACK TO SAVEPOINT denied_rpc');await db.query('ROLLBACK');
  assert.equal((await db.query("SELECT to_regnamespace('glohaus_recovery') AS scope")).rows[0].scope,null);
 }finally{await db.query('ROLLBACK').catch(()=>{});await db.end();}
});
