import {identifier} from './snapshot.mjs';
export const extensionsSql=`select e.extname,e.extversion,n.nspname as schema,pg_get_userbyid(e.extowner) as owner,pg_get_userbyid(n.nspowner) as schema_owner from pg_extension e join pg_namespace n on n.oid=e.extnamespace order by e.extname collate "C"`;
const supported=new Set(['pg_cron','pg_stat_statements','pgcrypto','plpgsql','supabase_vault','uuid-ossp']);
const schemas=new Set(['pg_catalog','extensions','vault']);
const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
export function extensionSetupSql(extensions,roles){
 const creators=new Map(),names=new Set(),prepared=new Map();
 for(const extension of extensions){
  const role=roles.find(value=>value.rolname===extension.owner);
  if(!supported.has(extension.extname)||names.has(extension.extname))throw new Error('EXTENSION_NAME_UNSUPPORTED');
  if(!schemas.has(extension.schema))throw new Error('EXTENSION_SCHEMA_UNSUPPORTED');
  if(!/^\d+(?:\.\d+){0,3}$/.test(extension.extversion))throw new Error('EXTENSION_VERSION_UNSUPPORTED');
  if(!role||typeof role.rolsuper!=='boolean')throw new Error('EXTENSION_OWNER_UNSUPPORTED');
  if(!roles.some(value=>value.rolname===extension.schema_owner))throw new Error('EXTENSION_NAMESPACE_OWNER_UNSUPPORTED');
  names.add(extension.extname);creators.set(role.rolname,role.rolsuper);
  if(extension.schema!=='pg_catalog'){
   if(prepared.has(extension.schema)&&prepared.get(extension.schema)!==extension.schema_owner)throw new Error('EXTENSION_SCHEMA_OWNER_CONFLICT');
   prepared.set(extension.schema,extension.schema_owner);
  }
 }
 if(!names.has('plpgsql'))throw new Error('EXTENSION_COVERAGE_UNSUPPORTED');
 const sql=['BEGIN;'];
 for(const [schema,owner] of prepared)sql.push(`CREATE SCHEMA IF NOT EXISTS ${identifier(schema)} AUTHORIZATION ${identifier(owner)};`,`ALTER SCHEMA ${identifier(schema)} OWNER TO ${identifier(owner)};`);
 // Local, network-disabled fixture only. Restore original attributes inside the
 // same transaction; this neither grants source access nor persists elevation.
 for(const [owner,superuser] of creators)if(!superuser)sql.push(`ALTER ROLE ${identifier(owner)} SUPERUSER;`);
 for(const extension of extensions)sql.push(`SET SESSION AUTHORIZATION ${identifier(extension.owner)};`,
  `CREATE EXTENSION IF NOT EXISTS ${identifier(extension.extname)} WITH SCHEMA ${identifier(extension.schema)} VERSION ${literal(extension.extversion)};`,'RESET SESSION AUTHORIZATION;');
 for(const [owner,superuser] of creators)if(!superuser)sql.push(`ALTER ROLE ${identifier(owner)} NOSUPERUSER;`);
 sql.push('COMMIT;');return sql.join('\n');
}
export function preparedExtensionToc(toc,extensions){
 const names=new Set(extensions.map(value=>value.extname)),prepared=new Set(extensions.map(value=>value.schema).filter(value=>value!=='pg_catalog'));
 return toc.split(/\r?\n/).filter(line=>{
  const extension=line.match(/^\d+; \d+ \d+ EXTENSION - ([\w-]+)(?:\s|$)/);
  if(extension){if(!names.has(extension[1]))throw new Error('EXTENSION_ARCHIVE_MISMATCH');return false;}
  const schema=line.match(/^\d+; \d+ \d+ SCHEMA - ([\w-]+)(?:\s|$)/);
  return !schema||!prepared.has(schema[1]);
 }).join('\n');
}
