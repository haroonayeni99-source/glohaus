import {test} from 'node:test';import assert from 'node:assert/strict';
import {identifier,rowInventorySql,rowInventory,assertRowInventory,sourceClient,SNAPSHOT_OPTIONS,beginSourceSnapshot} from './snapshot.mjs';
import {Client} from 'pg';
import {fileURLToPath} from 'node:url';
test('source connection forces full floating-point round-trip precision without weakening TLS or read-only access',()=>{
 const client=sourceClient({PGPASSWORD:'synthetic-not-a-credential',RECOVERY_CA_FILE:fileURLToPath(new URL('./snapshot.test.mjs',import.meta.url))});
 assert.equal(client.connectionParameters.options,`-c default_transaction_read_only=on ${SNAPSHOT_OPTIONS}`);
 assert.match(SNAPSHOT_OPTIONS,/extra_float_digits=3/);assert.equal(client.connectionParameters.ssl.rejectUnauthorized,true);
});
test('canonical snapshot overrides a pooler-style rounding default only inside its read-only transaction',{skip:!process.env.RECOVERY_FIXTURE_DATABASE_URL},async()=>{
 const db=new Client({connectionString:process.env.RECOVERY_FIXTURE_DATABASE_URL});await db.connect();
 try{
  await db.query('set extra_float_digits=0');await beginSourceSnapshot(db);
  const {rows:[row]}=await db.query("select current_setting('extra_float_digits') as digits,current_setting('transaction_read_only') as readonly,current_setting('search_path') as path");
  assert.deepEqual(row,{digits:'3',readonly:'on',path:'pg_catalog'});
  await assert.rejects(()=>db.query('create table public.recovery_must_not_write(id int)'),error=>error.code==='25006');
  await db.query('ROLLBACK');
  assert.equal((await db.query("select current_setting('extra_float_digits') as digits")).rows[0].digits,'0');
 }finally{await db.end();}
});
test('inventory identifiers cannot escape SQL quoting',()=>{
 assert.equal(identifier('a";drop table t;--'),'"a"";drop table t;--"');
 assert.match(rowInventorySql('a','b'),/from only "a"\."b" t$/);
 assert.match(rowInventorySql('a','b'),/order by to_jsonb\(t\)::text collate "C"/);
});
test('table comparison fails closed with only a fixed category and ordinal',()=>{
 const expected=[{schema:'private_schema',name:'private_table',rows:'19',sha256:'private-hash'}];
 assert.doesNotThrow(()=>assertRowInventory(expected,structuredClone(expected)));
 for(const [field,value,category] of [['schema','other','TABLE_SET'],['name','other','TABLE_SET'],['rows','20','TABLE_ROWS'],['sha256','different','TABLE_CONTENT']]){
  assert.throws(()=>assertRowInventory(expected,[{...expected[0],[field]:value}]),error=>{
   assert.equal(error.category,category);assert.equal(error.tableIndex,0);
   assert.doesNotMatch(JSON.stringify(error),/private_schema|private_table|private-hash/);return true;
  });
 }
 assert.throws(()=>assertRowInventory(expected,[]),error=>error.category==='TABLE_SET');
});
test('all enumerated table checksums and counts are preserved without row values',async()=>{
 const queries=[];const result=await rowInventory(async sql=>{queries.push(sql);return queries.length===1?[{schema:'auth',name:'users'},{schema:'beauty',name:'users'}]:[{rows:'2',sha256:'a'.repeat(64)}];});
 assert.equal(queries.length,3);assert.deepEqual(result.map(x=>[x.schema,x.name,x.rows]),[['auth','users','2'],['beauty','users','2']]);
});
