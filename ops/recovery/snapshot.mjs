import {readFileSync} from 'node:fs';
import {Client} from 'pg';
export const SNAPSHOT_OPTIONS='-c timezone=UTC -c extra_float_digits=3 -c search_path=pg_catalog';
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
export function assertRowInventory(expected,actual){
 if(expected.length!==actual.length)throw Object.assign(new Error('RESTORED_TABLE_MISMATCH'),{category:'TABLE_SET'});
 for(let index=0;index<expected.length;index++){
  const before=expected[index],after=actual[index];
  const category=before.schema!==after.schema||before.name!==after.name?'TABLE_SET':
   before.rows!==after.rows?'TABLE_ROWS':before.sha256!==after.sha256?'TABLE_CONTENT':null;
  // Only a fixed category/ordinal may leave the private runner, never table
  // identifiers, row counts, content hashes or production records.
  if(category)throw Object.assign(new Error('RESTORED_TABLE_MISMATCH'),{category,tableIndex:index});
 }
}
export function sourceClient(env=process.env){
 if(!env.PGPASSWORD||!env.RECOVERY_CA_FILE)throw new Error('SOURCE_BINDING_REQUIRED');
 return new Client({host:'aws-0-eu-west-2.pooler.supabase.com',port:5432,user:'postgres.tyycrmmczsgnowditnii',database:'postgres',
  password:env.PGPASSWORD,ssl:{ca:readFileSync(env.RECOVERY_CA_FILE,'utf8'),rejectUnauthorized:true},
  connectionTimeoutMillis:15000,query_timeout:120000,options:`-c default_transaction_read_only=on ${SNAPSHOT_OPTIONS}`});
}
export async function beginSourceSnapshot(db){
 await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 // Session poolers can ignore startup GUC options. Set canonical formatting
 // inside the read-only transaction, never on the role/database globally.
 await db.query("SET LOCAL extra_float_digits=3; SET LOCAL timezone='UTC'; SET LOCAL search_path=pg_catalog");
}
export async function openSourceSnapshot(env=process.env){
 const db=sourceClient(env);
 try{
  await db.connect();await beginSourceSnapshot(db);
  const {rows:[row]}=await db.query(`select pg_export_snapshot() as snapshot,current_setting('server_version_num')::int/10000 as major,current_setting('extra_float_digits')::int as float_digits,
   (select count(*)::int from vault.secrets) as vault_secrets,
   (select count(*)::int from pg_foreign_table) as foreign_tables,
   (select count(*)::int from pg_largeobject_metadata) as large_objects,
   (select rolname from pg_roles where oid=10) as bootstrap_role,
   exists(select 1 from pg_roles where rolname='recovery_restore_admin') as reserved_restore_role`);
  if(row.major!==17||row.float_digits!==3||row.vault_secrets!==0||row.foreign_tables!==0||row.large_objects!==0||row.bootstrap_role!=='supabase_admin'||row.reserved_restore_role||!/^[0-9A-F]+-[0-9A-F]+-[0-9]+$/.test(row.snapshot))
   throw new Error('SOURCE_COVERAGE_REQUIRES_EXTENSION');
  return {snapshot:row.snapshot,query:async sql=>(await db.query(sql)).rows,close:async()=>{try{await db.query('ROLLBACK');}finally{await db.end();}}};
 }catch(error){await db.end().catch(()=>{});const failure=new Error('SOURCE_SNAPSHOT_UNAVAILABLE');if(/^[0-9A-Z]{5}$/.test(error?.code??''))failure.code=error.code;throw failure;}
}
export const rolesSql=`select rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolconnlimit,rolbypassrls,rolvaliduntil::text,rolconfig from pg_roles where rolname not like 'pg_%' and rolname<>'recovery_restore_admin' order by rolname collate "C"`;
export const membershipsSql=`select granted.rolname as granted,member.rolname as member,grantor.rolname as grantor,m.admin_option,m.inherit_option,m.set_option from pg_auth_members m join pg_roles granted on granted.oid=m.roleid join pg_roles member on member.oid=m.member join pg_roles grantor on grantor.oid=m.grantor where member.rolname<>'recovery_restore_admin' order by granted.rolname collate "C",member.rolname collate "C",grantor.rolname collate "C"`;
export async function sequenceInventory(query){
 const sequences=await query(`select n.nspname as schema,c.relname as name,pg_get_userbyid(c.relowner) as owner,c.relacl::text as acl,s.seqstart::text,s.seqincrement::text,s.seqmax::text,s.seqmin::text,s.seqcache::text,s.seqcycle from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_sequence s on s.seqrelid=c.oid where n.nspname not like 'pg_%' order by n.nspname collate "C",c.relname collate "C"`);
 const result=[];
 for(const sequence of sequences){const [value]=await query(`select last_value::text,is_called from ${identifier(sequence.schema)}.${identifier(sequence.name)}`);result.push({...sequence,...value});}
 return result;
}
