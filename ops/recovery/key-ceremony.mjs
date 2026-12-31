import {mkdtempSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
import {recoveryCall} from './client.mjs';
export async function createRecoveryKey(call=recoveryCall){
 const status=await call({action:'status'});if(status.key_installed)return false;
 const home=mkdtempSync(join(tmpdir(),'glohaus-recovery-key-'));chmodSync(home,0o700);
 const gpg=(args)=>{const r=spawnSync('gpg',['--batch','--no-tty','--homedir',home,...args],{encoding:'utf8',timeout:120000,maxBuffer:1024*1024});if(r.status!==0)throw new Error('RECOVERY_KEY_CEREMONY_FAILED');return r.stdout;};
 try{
  gpg(['--pinentry-mode','loopback','--passphrase','','--quick-generate-key','GLOHAUS Recovery v1 <recovery@example.invalid>','rsa4096','encr','2y']);
  const fingerprint=gpg(['--with-colons','--list-keys']).split(/\r?\n/).find(x=>x.startsWith('fpr:'))?.split(':')[9];
  if(!/^[A-F0-9]{40}$/.test(fingerprint??''))throw new Error('RECOVERY_FINGERPRINT_FAILED');
  const publicKey=gpg(['--armor','--export',fingerprint]);
  const privateKey=gpg(['--pinentry-mode','loopback','--passphrase','','--armor','--export-secret-keys',fingerprint]);
  const result=await call({action:'key-install',fingerprint,publicKey,privateKey});
  if(result.installed!==true||result.fingerprint!==fingerprint)throw new Error('RECOVERY_KEY_INSTALLATION_NOT_CONFIRMED');
  return true;
 }finally{spawnSync('gpgconf',['--homedir',home,'--kill','gpg-agent'],{stdio:'ignore'});rmSync(home,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const installed=await createRecoveryKey();
 console.log(installed?'Recovery key installed in Vault. Independent custody still required; production capture remains disabled.':'Existing recovery key preserved. No production capture.');
}
