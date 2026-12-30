import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,statSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
test('Owner-recipient encryption roundtrip, permissions and wrong-key refusal',()=>{
 const dir=mkdtempSync(join(tmpdir(),'recovery-fixture-'));
 const gpg=(args)=>{const r=spawnSync('gpg',['--batch','--homedir',dir,...args],{encoding:'utf8'});assert.equal(r.status,0,'Fixture GPG operation failed: '+r.stderr);return r.stdout;};
 try {
  gpg(['--pinentry-mode','loopback','--passphrase','','--quick-generate-key','Isolated recovery fixture <fixture@example.invalid>','rsa3072','encr','1d']);
  const fingerprint=gpg(['--with-colons','--list-keys']).split('\n').find(x=>x.startsWith('fpr:')).split(':')[9];
  const key=join(dir,'public.asc');writeFileSync(key,gpg(['--armor','--export',fingerprint]));
  const raw=join(dir,'fixture.tar');const body=Buffer.from('Synthetic fixture only\nNo production rows or credentials\n');writeFileSync(raw,body);
  const encrypted=join(dir,'archive.gpg');
  let r=spawnSync('bash',[resolve('scripts/recovery-encrypt.sh'),raw,encrypted,key,fingerprint],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.equal(statSync(encrypted).mode&0o777,0o600);
  const decrypted=spawnSync('gpg',['--batch','--homedir',dir,'--decrypt',encrypted]);assert.equal(decrypted.status,0);assert.deepEqual(decrypted.stdout,body);
  assert.equal(readFileSync(encrypted).includes(body),false);
  r=spawnSync('bash',[resolve('scripts/recovery-encrypt.sh'),raw,join(dir,'wrong.gpg'),key,'A'.repeat(40)],{encoding:'utf8'});
  assert.notEqual(r.status,0);assert.equal(existsSync(join(dir,'wrong.gpg')),false);
  assert.equal((r.stdout+r.stderr).includes(body.toString()),false);
  r=spawnSync('bash',[resolve('scripts/recovery-encrypt.sh'),raw,encrypted,key,fingerprint],{encoding:'utf8'});assert.notEqual(r.status,0);assert.ok(existsSync(encrypted));
 } finally {rmSync(dir,{recursive:true,force:true});}
});
