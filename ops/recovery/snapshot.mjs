import {readFileSync} from 'node:fs';
import {Client} from 'pg';
export const identifier=value=>'"'+String(value).replaceAll('"','""')+'"';
export const tablesSql=`select n.nspname as schema,c.relname as name from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and n.nspname not like 'pg_%' and n.nspname<>'information_schema' order by n.nspname collate "C",c.relname collate "C"`;
export function rowInventorySql(schema,name){
 return `select count(*)::text as rows,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text,E'\\n' order by to_jsonb(t)::text collate "C"),''),'UTF8')),'hex') as sha256 from only ${identifier(schema)}.${identifier(name)} t`;
}
export async function rowInventory(query){
 const tables=await query(tablesSql);const result=[];
 for(const table of tables){const [value]=await query(rowInventorySql(table.schema,table.name));result.push({...table,...value});}
 return result;
}
export function sourceClient(env=process.env){
 if(!env.PGPASSWORD||!env.RECOVERY_CA_FILE)throw new Error('SOURCE_BINDING_REQUIRED');
 return new Client({host:'aws-0-eu-west-2.pooler.supabase.com',port:5432,user:'postgres.tyycrmmczsgnowditnii',database:'postgres',
  password:env.PGPASSWORD,ssl:{ca:readFileSync(env.RECOVERY_CA_FILE,'utf8'),rejectUnauthorized:true},
  connectionTimeoutMillis:15000,query_timeout:120000,options:'-c default_transaction_read_only=on -c timezone=UTC'});
}
export async function openSourceSnapshot(env=process.env){
 const db=sourceClient(env);
 try{
  await db.connect();await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const {rows:[row]}=await db.query(`select pg_export_snapshot() as snapshot,current_setting('server_version_num')::int/10000 as major,
   (select count(*)::int from vault.secrets) as vault_secrets,
   (select count(*)::int from pg_foreign_table) as foreign_tables,
   (select count(*)::int from pg_largeobject_metadata) as large_objects`);
  if(row.major!==17||row.vault_secrets!==0||row.foreign_tables!==0||row.large_objects!==0||!/^[0-9A-F]+-[0-9A-F]+-[0-9]+$/.test(row.snapshot))
   throw new Error('SOURCE_COVERAGE_REQUIRES_EXTENSION');
  return {snapshot:row.snapshot,query:async sql=>(await db.query(sql)).rows,close:async()=>{try{await db.query('ROLLBACK');}finally{await db.end();}}};
 }catch{await db.end().catch(()=>{});throw new Error('SOURCE_SNAPSHOT_UNAVAILABLE');}
}
