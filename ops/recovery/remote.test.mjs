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
