import {AUDIENCE} from '../../supabase/functions/glohaus-recovery/policy.mjs';
const BROKER='https://rqsyakggwmpkqzzogvll.supabase.co/functions/v1/glohaus-recovery';
let token,refreshAt=0;
export async function recoveryCall(body){
 try{
  if(!token||Date.now()>refreshAt){
   const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
   if(url.protocol!=='https:'||!url.hostname.endsWith('.actions.githubusercontent.com'))throw new Error();
   url.searchParams.set('audience',AUDIENCE);
   const r=await fetch(url,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error'});
   if(!r.ok)throw new Error();token=(await r.json()).value;
   if(typeof token!=='string'||token.length>16377)throw new Error();refreshAt=Date.now()+120000;
  }
  const r=await fetch(BROKER,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw new Error();const text=await r.text();if(text.length>32768)throw new Error();return JSON.parse(text);
 }catch{throw new Error('RECOVERY_BROKER_REQUEST_FAILED');}
}
export function privateStorageUrl(value){
 const url=new URL(value);
 if(url.protocol!=='https:'||url.hostname!=='rqsyakggwmpkqzzogvll.supabase.co'||!url.pathname.startsWith('/storage/v1/'))throw new Error('INVALID_STORAGE_DESTINATION');
 return url.toString();
}
