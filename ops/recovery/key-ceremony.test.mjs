import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
import {createRecoveryKey} from './key-ceremony.mjs';
test('existing key is preserved without generation or overwrite',async()=>{
 let calls=0;assert.equal(await createRecoveryKey(async(body)=>{calls++;assert.equal(body.action,'status');return {key_installed:true};}),false);assert.equal(calls,1);
});
test('hosted key courier creates a matching decryptable recipient without printing key material',{skip:process.env.RECOVERY_GPG_FIXTURE!=='true'},async()=>{
 let installed;const result=await createRecoveryKey(async(body)=>{
  if(body.action==='status')return {key_installed:false};
  assert.equal(body.action,'key-install');installed=body;
  assert.equal(body.privateKey.startsWith('-----BEGIN PGP PRIVATE KEY BLOCK-----'),true);
  assert.equal(body.publicKey.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----'),true);
  assert.equal(/^[A-F0-9]{40}$/.test(body.fingerprint),true);
  return {installed:true,fingerprint:body.fingerprint};
 });assert.equal(result,true);
 const home=mkdtempSync(join(tmpdir(),'recovery-courier-fixture-'));
 const gpg=(args,input)=>{const r=spawnSync('gpg',['--batch','--homedir',home,...args],{input,timeout:120000});assert.equal(r.status,0,'Fixture GPG operation failed');return r.stdout;};
 try{
  gpg(['--import'],installed.privateKey);
  const publicKey=join(home,'public.asc'),raw=join(home,'synthetic'),encrypted=join(home,'synthetic.gpg');
  const body=Buffer.from('Synthetic key-courier fixture only');writeFileSync(publicKey,installed.publicKey);writeFileSync(raw,body);
  const r=spawnSync('bash',[fileURLToPath(new URL('../../scripts/recovery-encrypt.sh',import.meta.url)),raw,encrypted,publicKey,installed.fingerprint]);
  assert.equal(r.status,0,'Fixture encryption failed');assert.deepEqual(gpg(['--decrypt',encrypted]),body);
 }finally{spawnSync('gpgconf',['--homedir',home,'--kill','gpg-agent'],{stdio:'ignore'});rmSync(home,{recursive:true,force:true});}
});
