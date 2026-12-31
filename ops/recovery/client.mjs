import {AUDIENCE,REPOSITORY,WORKFLOW} from '../../supabase/functions/glohaus-recovery/policy.mjs';
const BROKER='https://rqsyakggwmpkqzzogvll.supabase.co/functions/v1/glohaus-recovery';
const failureCodes=new Set(['OIDC_ENDPOINT_REFUSED','OIDC_REQUEST_FAILED','OIDC_TOKEN_UNAVAILABLE','RECOVERY_IDENTITY_DENIED','RECOVERY_CONTROL_REFUSED','RECOVERY_REQUEST_REFUSED','RECOVERY_BROKER_UNAVAILABLE','RECOVERY_RESPONSE_INVALID']);
export function tokenScopeChecks(token){
 try{
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
  const expected={iss:'https://token.actions.githubusercontent.com',aud:AUDIENCE,repository:REPOSITORY,
   repository_id:'1378925522',repository_owner_id:'328868478',repository_owner:'haroonayeni99-source',
   ref:'refs/heads/main',environment:'production-recovery',workflow_ref:WORKFLOW,runner_environment:'github-hosted'};
  // Diagnostic booleans only. These unsigned local checks NEVER authorise access.
  return {...Object.fromEntries(Object.entries(expected).map(([k,v])=>[k,claims[k]===v])),
   event:['workflow_dispatch','schedule'].includes(claims.event_name),run_id_type:typeof claims.run_id==='string',
   run_attempt_type:typeof claims.run_attempt==='string',workflow_identity_permitted:claims.job_workflow_ref===undefined||(claims.job_workflow_ref===WORKFLOW&&typeof claims.job_workflow_sha==='string'&&/^[a-f0-9]{40}$/.test(claims.job_workflow_sha)&&claims.job_workflow_sha===claims.workflow_sha)};
 }catch{return {token_shape:false};}
}
export function recoveryClient({env=process.env,transport=fetch,diagnostic=()=>{}}={}){
 let token,refreshAt=0;
 return async(body)=>{
  try{
   if(!token||Date.now()>refreshAt){
    const url=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
    if(url.protocol!=='https:'||!url.hostname.endsWith('.actions.githubusercontent.com'))throw new Error('OIDC_ENDPOINT_REFUSED');
    url.searchParams.set('audience',AUDIENCE);
    const r=await transport(url,{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw new Error('OIDC_REQUEST_FAILED');token=(await r.json()).value;
    if(typeof token!=='string'||token.length>16377)throw new Error('OIDC_TOKEN_UNAVAILABLE');refreshAt=Date.now()+120000;
   }
   const r=await transport(BROKER,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!r.ok){
    if(r.status===403){diagnostic(tokenScopeChecks(token));throw new Error('RECOVERY_IDENTITY_DENIED');}
    if(r.status===409)throw new Error('RECOVERY_CONTROL_REFUSED');
    if(r.status===400)throw new Error('RECOVERY_REQUEST_REFUSED');
    throw new Error('RECOVERY_BROKER_UNAVAILABLE');
   }
   const text=await r.text();if(text.length>32768)throw new Error('RECOVERY_RESPONSE_INVALID');return JSON.parse(text);
  }catch(error){throw new Error(failureCodes.has(error?.message)?error.message:'RECOVERY_TRANSPORT_FAILED');}
 };
}
export const recoveryCall=recoveryClient({diagnostic:checks=>console.log('Recovery scope checks: '+JSON.stringify(checks))});
export function privateStorageUrl(value){
 const url=new URL(value);
 if(url.protocol!=='https:'||url.hostname!=='rqsyakggwmpkqzzogvll.supabase.co'||!url.pathname.startsWith('/storage/v1/'))throw new Error('INVALID_STORAGE_DESTINATION');
 return url.toString();
}
