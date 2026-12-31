import {test} from 'node:test';import assert from 'node:assert/strict';
import {recoveryClient,tokenScopeChecks,privateStorageUrl} from './client.mjs';
const env={ACTIONS_ID_TOKEN_REQUEST_URL:'https://pipelines.actions.githubusercontent.com/fixture',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'synthetic-request-token'};
test('connection categories never disclose raw provider errors or credentials',async()=>{
 for(const [status,category]of [[403,'RECOVERY_IDENTITY_DENIED'],[409,'RECOVERY_CONTROL_REFUSED'],[400,'RECOVERY_REQUEST_REFUSED'],[500,'RECOVERY_BROKER_UNAVAILABLE']]){
  let calls=0,diagnostic;
  const client=recoveryClient({env,diagnostic:v=>{diagnostic=v;},transport:async()=>{
   if(++calls===1)return new Response(JSON.stringify({value:'header.'+Buffer.from(JSON.stringify({private:'synthetic-secret'})).toString('base64url')+'.signature'}));
   return new Response('synthetic-private-provider-error',{status});}});
  await assert.rejects(client({action:'status'}),e=>e.message===category);
  if(status===403){assert.equal(JSON.stringify(diagnostic).includes('synthetic-secret'),false);assert.ok(Object.values(diagnostic).every(x=>typeof x==='boolean'));}
 }
 const client=recoveryClient({env,transport:async()=>{throw new Error('synthetic-secret');}});
 await assert.rejects(client({action:'status'}),e=>e.message==='RECOVERY_TRANSPORT_FAILED');
});
test('unsigned claim diagnostics contain booleans only and cannot authorise a call',()=>{
 assert.deepEqual(tokenScopeChecks('invalid'),{token_shape:false});
 assert.equal(Object.values(tokenScopeChecks('x.'+Buffer.from(JSON.stringify({environment:'private-value'})).toString('base64url')+'.y')).every(v=>typeof v==='boolean'),true);
});
test('private storage transport rejects alternate hosts and non-HTTPS destinations',()=>{
 assert.ok(privateStorageUrl('https://rqsyakggwmpkqzzogvll.supabase.co/storage/v1/object/sign/example'));
 for(const url of ['https://untrusted.invalid/storage/v1/a','http://rqsyakggwmpkqzzogvll.supabase.co/storage/v1/a','https://rqsyakggwmpkqzzogvll.supabase.co/rest/v1/a'])assert.throws(()=>privateStorageUrl(url));
});
