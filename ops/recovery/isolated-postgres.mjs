import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {commandFailure} from './command-failure.mjs';
import {extensionsSql,extensionSetupSql,preparedExtensionToc} from './extension-restore.mjs';
import {SNAPSHOT_OPTIONS} from './snapshot.mjs';
// Match the production provider's PostgreSQL/extension image. Never start its
// application stack, expose a port or attach a production credential.
export const RESTORE_IMAGE='public.ecr.aws/supabase/postgres:17.6.1.166';
export const RESTORE_IMAGES=[RESTORE_IMAGE,'supabase/postgres:17.6.1.166'];
const cleanEnv=()=>({PATH:process.env.PATH,HOME:process.env.HOME});
export function docker(args,input,timeout=120000,onError=()=>{}){
 const result=spawnSync('docker',args,{input,env:cleanEnv(),timeout,maxBuffer:32*1024*1024});
 if(result.status!==0){
  onError(result.stderr);
  const error=result.stderr?.toString()??'';
  const category=/manifest unknown|not found|name unknown/i.test(error)?'IMAGE_NOT_FOUND':/no basic auth|denied|unauthorized/i.test(error)?'REGISTRY_ACCESS_REFUSED':/timeout|timed out/i.test(error)?'TIMEOUT':result.error?.code==='ENOBUFS'?'OUTPUT_LIMIT':/too many|toomanyrequests|429/i.test(error)?'REGISTRY_RATE_LIMIT':'OPERATION_FAILED';
  const failure=new Error('ISOLATED_POSTGRES_'+(args[0]==='pull'?'PULL_':'')+category);
  failure.category=commandFailure(result);
  const sqlstate=error.match(/ERROR:\s+([0-9A-Z]{5}):/);
  if(sqlstate)failure.code=sqlstate[1];throw failure;
 }
 return result.stdout;
}
export async function isolatedPostgres({diagnostic=()=>{}}={}){
 const name='glohaus-restore-'+randomBytes(8).toString('hex');
 const program=`set -eu
 bin=$(pg_config --bindir)
 "$bin/initdb" -D /restore/data -U supabase_admin --locale-provider=icu --icu-locale=en-US --locale=en_US.UTF-8 -E UTF8 >/tmp/init.log 2>&1
 exec "$bin/postgres" -D /restore/data -c unix_socket_directories=/tmp -c listen_addresses='' -c shared_preload_libraries=pg_cron -c cron.database_name=postgres -c cron.launch_active_jobs=off -c timezone=UTC
 `;
 let image;
 for(const candidate of RESTORE_IMAGES){
  if(spawnSync('docker',['image','inspect',candidate],{env:cleanEnv(),timeout:10000,stdio:'ignore'}).status===0){image=candidate;break;}
 }
 if(!image){
  let failure;
  // Provider-maintained mirror, same exact version; no arbitrary registry/image.
  for(const candidate of RESTORE_IMAGES){
   try{docker(['pull','--quiet',candidate],undefined,300000);image=candidate;break;}
   catch(error){failure=error;}
  }
  if(!image)throw failure??new Error('ISOLATED_IMAGE_UNAVAILABLE');
 }
 docker(['run','--detach','--name',name,'--network','none','--user','postgres',
  '--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
  '--memory','768m','--cpus','2','--pids-limit','128',
  '--tmpfs','/restore:mode=1777','--tmpfs','/tmp:mode=1777',
  '--entrypoint','bash',image,'-c',program]);
 const close=()=>{try{docker(['rm','--force',name]);}catch{throw new Error('ISOLATED_POSTGRES_CLEANUP_FAILED');}};
 try{
  const settings=JSON.parse(docker(['inspect',name]).toString())[0];
  if(settings.HostConfig.NetworkMode!=='none'||!settings.HostConfig.ReadonlyRootfs||
   settings.HostConfig.PortBindings&&Object.keys(settings.HostConfig.PortBindings).length||
   (settings.Config.Env??[]).some(x=>/^(PGPASSWORD|SUPABASE_|STRIPE_|ACTIONS_ID_TOKEN)/.test(x)))
   throw new Error('ISOLATED_POSTGRES_CONFIGURATION_UNSAFE');
  let ready=false;
  for(let attempt=0;attempt<45;attempt++){
   const r=spawnSync('docker',['exec',name,'pg_isready','-h','/tmp','-U','recovery_restore_admin'],{env:cleanEnv(),timeout:5000,stdio:'ignore'});
   if(r.status===0){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!ready)throw new Error('ISOLATED_POSTGRES_STARTUP_FAILED');
  // Preserve the provider's bootstrap role/OID for GRANTED BY replay. A
  // separate local-only controller remains excluded from source inventories.
  docker(['exec','-i',name,'psql','-X','-q','-h','/tmp','-U','supabase_admin','-d','postgres','--set=ON_ERROR_STOP=1'],
   'CREATE ROLE recovery_restore_admin SUPERUSER LOGIN;');
  const query=sql=>docker(['exec','-e',`PGOPTIONS=${SNAPSHOT_OPTIONS}`,'-i',name,'psql','-X','-q','-A','-t','-h','/tmp','-U','recovery_restore_admin','-d','postgres','--set=ON_ERROR_STOP=1','--set=VERBOSITY=verbose'],sql).toString().trim();
  if(query("select current_setting('cron.launch_active_jobs')='off' and current_setting('listen_addresses')='' and current_setting('server_version_num')::int/10000=17 and current_setting('extra_float_digits')='3';")!=='t')
   throw new Error('ISOLATION_NOT_CONFIRMED');
  const extensionInventory=()=>JSON.parse(query(`select coalesce(json_agg(q),'[]'::json)::text from (${extensionsSql}) q;`));
  const restore=(bytes,extensions,roles)=>{
   query(extensionSetupSql(extensions,roles));
   if(JSON.stringify(extensionInventory())!==JSON.stringify(extensions))throw new Error('RESTORED_EXTENSION_MISMATCH');
   const toc=docker(['exec','-i',name,'pg_restore','--list'],bytes).toString();
   docker(['exec','-i',name,'sh','-c','umask 077; cat > /tmp/recovery-toc'],preparedExtensionToc(toc,extensions));
   const result=docker(['exec','-i',name,'pg_restore','--exit-on-error','--use-list=/tmp/recovery-toc','--single-transaction','--clean','--if-exists','-h','/tmp','-U','recovery_restore_admin','-d','postgres'],bytes,300000,diagnostic);
   if(JSON.stringify(extensionInventory())!==JSON.stringify(extensions))throw new Error('RESTORED_EXTENSION_MISMATCH');
   return result;
  };
  return {query,close,image,restore,dumpRoles:()=>docker(['exec',name,'pg_dumpall','--roles-only','--no-role-passwords','-h','/tmp','-U','recovery_restore_admin']),dump:()=>docker(['exec',name,'pg_dump','--format=custom','--create','-h','/tmp','-U','recovery_restore_admin','-d','postgres'])};
 }catch(error){close();throw error;}
}
