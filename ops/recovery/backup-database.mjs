import {commandFailure} from './command-failure.mjs';
import {mkdtempSync,chmodSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawnSync} from 'node:child_process';
import {openSourceSnapshot,rowInventory,assertRowInventory,sequenceInventory,rolesSql,membershipsSql} from './snapshot.mjs';
import {recoveryCall} from './client.mjs';import {archiveStorage,digest} from './storage.mjs';
import {isolatedPostgres} from './isolated-postgres.mjs';
import {assertSequenceWindow,sequenceHighWaterSql} from './sequence-window.mjs';
import {prepareRoleRestore} from './role-bootstrap.mjs';
import {extensionsSql} from './extension-restore.mjs';
let stage='PREFLIGHT',source,restore;
const home=mkdtempSync(join(tmpdir(),'glohaus-db-recovery-'));chmodSync(home,0o700);
const execute=(name,args,{input,env={PATH:process.env.PATH,HOME:home},timeout=300000}={})=>{
 const result=spawnSync(name,args,{input,env,timeout,maxBuffer:32*1024*1024});
 if(result.status!==0){const error=new Error('PRIVATE_OPERATION_FAILED');error.category=commandFailure(result);throw error;}return result.stdout;
};
const gpg=(args,input)=>execute('gpg',['--batch','--no-tty','--homedir',join(home,'gpg'),...args],{input,env:{PATH:process.env.PATH,HOME:home}});
try{
 const state=await recoveryCall({action:'status'});
 if(!state.independent_custody_verified||state.reserved_parts>=state.maximum_parts)throw new Error('CUSTODY_OR_CAPACITY_UNAVAILABLE');
 const info=await recoveryCall({action:'key-info'});
 if(!/^[A-F0-9]{40}$/.test(info.fingerprint??''))throw new Error('INVALID_RECIPIENT');
 // Establish and inspect the isolated target BEFORE capturing any production data.
 stage='ISOLATED_TARGET';restore=await isolatedPostgres();
 stage='SOURCE_SNAPSHOT';source=await openSourceSnapshot();
 stage='SOURCE_TABLE_INVENTORY';
 const expectedRows=await rowInventory(source.query);
 stage='SOURCE_SEQUENCE_INVENTORY';const initialSequences=await sequenceInventory(source.query);
 stage='SOURCE_ROLE_INVENTORY';const expectedRoles=await source.query(rolesSql),expectedMemberships=await source.query(membershipsSql);
 stage='SOURCE_EXTENSION_INVENTORY';const expectedExtensions=await source.query(extensionsSql);
 const catalogSql=readFileSync(new URL('../../scripts/recovery-inventory.sql',import.meta.url),'utf8');
 stage='SOURCE_PERMISSION_INVENTORY';const expectedCatalog=JSON.parse((await source.query(`select json_agg(q)::text as value from (${catalogSql.trim().replace(/;$/,'')}) q`))[0].value);
 const pgEnv={PATH:process.env.PATH,HOME:process.env.HOME,PGPASSWORD:process.env.PGPASSWORD,
  PGHOST:'aws-0-eu-west-2.pooler.supabase.com',PGPORT:'5432',PGUSER:'postgres.tyycrmmczsgnowditnii',PGDATABASE:'postgres',
  PGSSLMODE:'verify-full',PGSSLROOTCERT:'/run/recovery/ca.pem',PGCONNECT_TIMEOUT:'15',
  PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=120000 -c timezone=UTC'};
 const dump=(command,args)=>execute('docker',['run','--rm','--user','postgres','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
  '--mount',`type=bind,src=${process.env.RECOVERY_CA_FILE},dst=/run/recovery/ca.pem,readonly`,
  ...Object.keys(pgEnv).filter(x=>x.startsWith('PG')).flatMap(x=>['-e',x]),
  '--entrypoint',command,restore.image,...args],{env:pgEnv});
 stage='SOURCE_ROLE_DUMP';const roles=dump('pg_dumpall',['--roles-only','--no-role-passwords','--no-password']);
 stage='SOURCE_DATABASE_DUMP';const database=dump('pg_dump',['--format=custom','--create','--no-password','--snapshot',source.snapshot]);
 stage='SOURCE_DUMP_HEADER_CHECK';
 if(database.subarray(0,5).toString()!=='PGDMP')throw new Error('INVALID_DUMP');
 stage='SOURCE_SEQUENCE_RECHECK';
 const expectedSequences=await sequenceInventory(source.query);
 assertSequenceWindow(initialSequences,initialSequences,expectedSequences);
 stage='SOURCE_SNAPSHOT_CLOSE';
 await source.close();source=null;
 writeFileSync(join(home,'roles.sql'),roles,{mode:0o600});
 writeFileSync(join(home,'database.dump'),database,{mode:0o600});
 writeFileSync(join(home,'inventory.json'),JSON.stringify({rows:expectedRows,catalog:expectedCatalog,sequences:expectedSequences,initialSequences,sequenceRecovery:'bounded-forward-high-water-v1',extensions:expectedExtensions,roles:expectedRoles,memberships:expectedMemberships}),{mode:0o600});
 execute('tar',['-cf',join(home,'database.tar'),'-C',home,'roles.sql','database.dump','inventory.json']);
 const plaintextDigest=digest(readFileSync(join(home,'database.tar')));
 stage='ENCRYPTION';execute('mkdir',['-m','700',join(home,'gpg')]);
 gpg(['--import'],info.publicKey);
 const keys=gpg(['--with-colons','--list-keys']).toString().split(/\r?\n/).filter(x=>x.startsWith('fpr:')).map(x=>x.split(':')[9]);
 if(keys.length!==1||keys[0]!==info.fingerprint)throw new Error('RECIPIENT_MISMATCH');
 gpg(['--trust-model','always','--cipher-algo','AES256','--compress-algo','none','--no-encrypt-to','--recipient',info.fingerprint,
  '--output',join(home,'database.gpg'),'--encrypt',join(home,'database.tar')]);
 const encrypted=readFileSync(join(home,'database.gpg'));
 stage='PRIVATE_ARCHIVE_ROUNDTRIP';const downloaded=await archiveStorage()(encrypted,1);
 // Remove local originals: only actual destination readback is used for recovery.
 for(const file of ['roles.sql','database.dump','inventory.json','database.tar','database.gpg'])rmSync(join(home,file));
 const key=await recoveryCall({action:'key-read'});
 if(key.fingerprint!==info.fingerprint)throw new Error('PRIVATE_RECIPIENT_MISMATCH');
 gpg(['--import'],key.privateKey);key.privateKey=null;
 writeFileSync(join(home,'downloaded.gpg'),downloaded,{mode:0o600});
 gpg(['--output',join(home,'restored.tar'),'--decrypt',join(home,'downloaded.gpg')]);
 if(digest(readFileSync(join(home,'restored.tar')))!==plaintextDigest)throw new Error('ARCHIVE_DIGEST_MISMATCH');
 execute('tar',['-xf',join(home,'restored.tar'),'--no-same-owner','-C',home]);
 stage='ISOLATED_ROLE_RESTORE';restore.query(prepareRoleRestore(readFileSync(join(home,'roles.sql'),'utf8')));
 stage='ISOLATED_DATABASE_RESTORE';
 restore.restore(readFileSync(join(home,'database.dump')),expectedExtensions,expectedRoles);
 stage='RESTORED_DATA_AND_PERMISSION_COMPARISON';
 const restoredQuery=async sql=>JSON.parse(restore.query(`select coalesce(json_agg(q),'[]'::json)::text from (${sql}) q;`));
 stage='RESTORED_SEQUENCE_WINDOW';
 assertSequenceWindow(initialSequences,await sequenceInventory(restoredQuery),expectedSequences);
 // This target has no network/listener/scheduler. Never set a production counter.
 restore.query(sequenceHighWaterSql(expectedSequences));
 stage='RESTORED_TABLE_INVENTORY';
 const restoredRows=await rowInventory(restoredQuery);
 stage='RESTORED_SEQUENCE_COMPARISON';
 if(JSON.stringify(await sequenceInventory(restoredQuery))!==JSON.stringify(expectedSequences))throw new Error('RESTORED_SEQUENCE_MISMATCH');
 stage='RESTORED_ROLE_COMPARISON';
 if(JSON.stringify(await restoredQuery(rolesSql))!==JSON.stringify(expectedRoles))throw new Error('RESTORED_ROLE_MISMATCH');
 stage='RESTORED_MEMBERSHIP_COMPARISON';
 if(JSON.stringify(await restoredQuery(membershipsSql))!==JSON.stringify(expectedMemberships))throw new Error('RESTORED_MEMBERSHIP_MISMATCH');
 stage='RESTORED_TABLE_COMPARISON';
 assertRowInventory(expectedRows,restoredRows);
 stage='RESTORED_PERMISSION_INVENTORY';
 const restoredCatalog=JSON.parse(restore.query(`select json_agg(q)::text from (${catalogSql.trim().replace(/;$/,'')}) q;`));
 stage='RESTORED_PERMISSION_COMPARISON';
 if(JSON.stringify(restoredCatalog)!==JSON.stringify(expectedCatalog))throw new Error('RESTORED_PERMISSION_MISMATCH');
 stage='RESTORED_ISOLATION_COMPARISON';
 if(restore.query("select current_setting('cron.launch_active_jobs')='off' and current_setting('listen_addresses')='';")!=='t')throw new Error('ISOLATION_DRIFT');
 console.log('Production database archive encrypted, privately stored, downloaded and restored into a fresh network-disabled instance. All table row counts/checksums and application Auth/grants/RLS/function inventory matched.');
 console.log(JSON.stringify({databaseOnly:true,verifiedTables:expectedRows.length,encryptedBytes:encrypted.length,encryptedSha256:digest(encrypted),migrationReleaseApproved:false}));
 console.log('External configuration, runtime credential rebindings, actual media recovery and recurring retention remain separate requirements. No production migrations authorised by this result.');
}catch(error){
 const code=/^[0-9A-Z]{5}$/.test(error?.code??'')?'_SQLSTATE_'+error.code:'';
 const category=['TIMEOUT','OUTPUT_LIMIT','PERMISSION','SNAPSHOT','TLS','CREDENTIAL','VERSION','UNCLASSIFIED','OBJECT_EXISTS','EXTENSION','CONFIGURATION','CONSTRAINT','SEQUENCE_OWNER','SEQUENCE_ACL','SEQUENCE_DEFINITION','TABLE_SET','TABLE_ROWS','TABLE_CONTENT'].includes(error?.category)?'_CATEGORY_'+error.category:'';
 const check=['SEQUENCE_DEFINITION_CHANGED','SEQUENCE_STATE_UNSUPPORTED','SEQUENCE_STATE_REGRESSED','SEQUENCE_CAPTURE_OUTSIDE_WINDOW'].includes(error?.message)?'_CHECK_'+error.message:'';
 const ordinal=category&&Number.isSafeInteger(error?.tableIndex)&&error.tableIndex>=0&&error.tableIndex<10000?'_TABLE_INDEX_'+error.tableIndex:'';
 console.error('DATABASE_RECOVERY_FAILED_AT_'+stage+code+category+check+ordinal);process.exitCode=1;
}finally{
 if(source)await source.close().catch(()=>{});
 if(restore)try{restore.close();}catch{console.error('ISOLATED_CLEANUP_FAILED');process.exitCode=1;}
 spawnSync('gpgconf',['--homedir',join(home,'gpg'),'--kill','gpg-agent'],{stdio:'ignore'});
 rmSync(home,{recursive:true,force:true});
}
