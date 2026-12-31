import {mkdtempSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {recoveryCall} from './client.mjs';import {archiveStorage,digest} from './storage.mjs';

export async function verifyStorage({call=recoveryCall,transfer=archiveStorage()}={}){
 const status=await call({action:'status'});
 if(!status.independent_custody_verified)throw new Error('INDEPENDENT_CUSTODY_REQUIRED');
 const info=await call({action:'key-info'});
 if(!/^[A-F0-9]{40}$/.test(info.fingerprint??''))throw new Error('RECIPIENT_INVALID');
 const home=mkdtempSync(join(tmpdir(),'glohaus-storage-check-'));chmodSync(home,0o700);
 const gpg=(args,input)=>{
  const result=spawnSync('gpg',['--batch','--no-tty','--homedir',home,...args],{input,timeout:120000,maxBuffer:2*1024*1024});
  if(result.status!==0)throw new Error('RECOVERY_CRYPTO_CHECK_FAILED');return result.stdout;
 };
 try{
  gpg(['--import'],info.publicKey);
  const fingerprints=gpg(['--with-colons','--list-keys']).toString().split(/\r?\n/).filter(x=>x.startsWith('fpr:')).map(x=>x.split(':')[9]);
  if(fingerprints.length!==1||fingerprints[0]!==info.fingerprint)throw new Error('RECIPIENT_MISMATCH');
  const original=Buffer.concat([Buffer.from('GLOHAUS synthetic hosted recovery verification v1\n'),randomBytes(1024)]);
  const encrypted=gpg(['--trust-model','always','--cipher-algo','AES256','--compress-algo','none','--no-encrypt-to','--recipient',info.fingerprint,'--encrypt'],original);
  const downloaded=await transfer(encrypted);
  // Read back from the actual private destination before importing the Vault key.
  const key=await call({action:'key-read'});
  if(key.fingerprint!==info.fingerprint)throw new Error('PRIVATE_RECIPIENT_MISMATCH');
  gpg(['--import'],key.privateKey);key.privateKey=null;
  const decrypted=gpg(['--decrypt'],downloaded);
  if(digest(decrypted)!==digest(original))throw new Error('DECRYPTED_CONTENT_MISMATCH');
  // A corrupt ciphertext must not produce an accepted recovery result.
  const corrupt=Buffer.from(downloaded);corrupt[Math.floor(corrupt.length/2)]^=1;
  const rejected=spawnSync('gpg',['--batch','--no-tty','--homedir',home,'--decrypt'],{input:corrupt,timeout:15000});
  if(rejected.status===0)throw new Error('CORRUPTION_NOT_REJECTED');
  return {encryptedBytes:encrypted.length,sha256:digest(encrypted)};
 }finally{
  spawnSync('gpgconf',['--homedir',home,'--kill','gpg-agent'],{stdio:'ignore'});
  rmSync(home,{recursive:true,force:true});
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const result=await verifyStorage();console.log('Actual private storage upload, download, checksum, Vault decryption and corruption rejection passed. Synthetic content only.');
  console.log(JSON.stringify(result));
 }catch(error){console.error(['INDEPENDENT_CUSTODY_REQUIRED','RECIPIENT_INVALID','RECIPIENT_MISMATCH','PRIVATE_RECIPIENT_MISMATCH','DECRYPTED_CONTENT_MISMATCH','CORRUPTION_NOT_REJECTED','RECOVERY_CRYPTO_CHECK_FAILED','ENCRYPTED_UPLOAD_VERIFICATION_FAILED','ENCRYPTED_DOWNLOAD_VERIFICATION_FAILED'].includes(error?.message)?error.message:'HOSTED_STORAGE_VERIFICATION_FAILED');process.exitCode=1;}
}
