import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT,jwtVerify} from 'jose';
import {principal,request,verifier,AUDIENCE,WORKFLOW} from '../../supabase/functions/glohaus-recovery/policy.mjs';
const base={repository:'haroonayeni99-source/glohaus',repository_id:'1378925522',repository_owner_id:'328868478',
repository_owner:'haroonayeni99-source',ref:'refs/heads/main',environment:'production-recovery',workflow_ref:WORKFLOW,
runner_environment:'github-hosted',event_name:'workflow_dispatch',run_id:'12345',run_attempt:'1'};
test('only exact main recovery workflow and immutable identities qualify',()=>{
 assert.deepEqual(principal(base),{job:'12345-1',event:'workflow_dispatch'});
 for(const key of ['repository','repository_id','repository_owner_id','repository_owner','ref','environment','workflow_ref','runner_environment']){
  assert.throws(()=>principal({...base,[key]:'untrusted'}));const missing={...base};delete missing[key];assert.throws(()=>principal(missing));
 }
 for(const event_name of ['pull_request','pull_request_target','push','repository_dispatch'])assert.throws(()=>principal({...base,event_name}));
 assert.equal(principal({...base,event_name:'schedule'}).event,'schedule');
 assert.throws(()=>principal({...base,job_workflow_ref:'untrusted/reusable'}));
 const self={...base,job_workflow_ref:WORKFLOW,workflow_sha:'a'.repeat(40),job_workflow_sha:'a'.repeat(40)};
 assert.equal(principal(self).job,'12345-1');
 for(const patch of [{job_workflow_sha:undefined},{job_workflow_sha:'b'.repeat(40)},{job_workflow_ref:null},{job_workflow_ref:'other/workflow@refs/heads/main'},{workflow_sha:undefined}])assert.throws(()=>principal({...self,...patch}));

 for(const value of ['', '../other','0','1/2','1.2',123]){
 assert.throws(()=>principal({...base,run_id:value}));assert.throws(()=>principal({...base,run_attempt:value}));}
});
test('archive requests address only this run and bounded encrypted parts',()=>{
 const p=principal(base);
 assert.deepEqual(request({action:'upload',part:0,bucket:'public',path:'other/private-key'},p),
 {action:'upload',job:'12345-1',part:0,path:'12345-1/part-00.gpg'});
 for(const part of [-1,10,1.5,'0',null])assert.throws(()=>request({action:'upload',part},p));
 for(const action of ['delete','list','overwrite','public-url','rotate-key'])assert.throws(()=>request({action},p));
});
test('key installation is bounded and manual',()=>{
 const p=principal(base),r={action:'key-install',fingerprint:'A'.repeat(40),
 privateKey:'-----BEGIN PGP PRIVATE KEY BLOCK-----\nfixture',publicKey:'-----BEGIN PGP PUBLIC KEY BLOCK-----\nfixture'};
 assert.equal(request(r,p).action,'key-install');
 assert.throws(()=>request(r,{...p,event:'schedule'}));
 for(const patch of [{fingerprint:'wrong'},{privateKey:'secret'},{privateKey:'x'.repeat(16001)},{publicKey:undefined}])assert.throws(()=>request({...r,...patch},p));
 for(const body of [null,[],{},'upload'])assert.throws(()=>request(body,p));
});
test('signature, issuer, audience, freshness and signed workflow scope are mandatory',async()=>{
 const key=await generateKeyPair('RS256'),other=await generateKeyPair('RS256');
 const verify=verifier(jwtVerify,key.publicKey);
 const token=(claims=base,issuer='https://token.actions.githubusercontent.com',audience=AUDIENCE,expires='5m',signing=key.privateKey)=>
 new SignJWT(claims).setProtectedHeader({alg:'RS256'}).setIssuer(issuer).setAudience(audience).setIssuedAt().setNotBefore('0s').setExpirationTime(expires).sign(signing);
 assert.equal((await verify('Bearer '+await token())).job,'12345-1');
 assert.equal((await verify('Bearer '+await token({...base,job_workflow_ref:WORKFLOW,workflow_sha:'a'.repeat(40),job_workflow_sha:'a'.repeat(40)}))).job,'12345-1');
 for(const bad of [await token(base,'https://untrusted.invalid'),await token(base,undefined,'wrong'),
 await token(base,undefined,undefined,'-20s'),await token(base,undefined,undefined,undefined,other.privateKey),
 await token({...base,ref:'refs/pull/1/merge'}),await token({...base,repository_id:'999'})])
 await assert.rejects(verify('Bearer '+bad));
 for(const bad of [null,'', 'Bearer unsigned.payload.', 'Bearer '+'x'.repeat(16384)])await assert.rejects(verify(bad));
});
