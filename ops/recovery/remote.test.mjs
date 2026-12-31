import {test} from 'node:test';import assert from 'node:assert/strict';
test('deployed QA broker refuses anonymous and invalid identities',{skip:process.env.RECOVERY_REMOTE_SMOKE!=='true'},async()=>{
 const url='https://rqsyakggwmpkqzzogvll.supabase.co/functions/v1/glohaus-recovery';
 assert.equal((await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)})).status,405);
 for(const headers of [{},{Authorization:'Bearer invalid.jwt.token'}]){
  const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
   headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({action:'key-read'})});
  assert.equal(r.status,403);assert.deepEqual(await r.json(),{error:'IDENTITY_DENIED'});
 }
});

// Actual existing synthetic object: no public URL may expose its ciphertext.
test('private recovery bucket has no anonymous public object delivery',{skip:process.env.RECOVERY_REMOTE_SMOKE!=='true'},async()=>{
 const r=await fetch('https://rqsyakggwmpkqzzogvll.supabase.co/storage/v1/object/public/glohaus-encrypted-recovery-v1/52962357296-1/part-00.gpg',{redirect:'error',signal:AbortSignal.timeout(20000)});
 assert.ok([400,401,403,404].includes(r.status));
});
