/* global Deno */
import {createRemoteJWKSet,jwtVerify} from 'npm:jose@6.1.3';
import {createClient} from 'npm:@supabase/supabase-js@2.116.0';
import {PART_BYTES,request,verifier} from './policy.mjs';
const DESTINATION='https://rqsyakggwmpkqzzogvll.supabase.co',BUCKET='glohaus-encrypted-recovery-v1';
const verify=verifier(jwtVerify,createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'),{timeoutDuration:5000,cooldownDuration:30000}));
const headers={'content-type':'application/json','cache-control':'no-store'};
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
Deno.serve(async(req)=>{
 if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 let actor;try{actor=await verify(req.headers.get('authorization'));}catch{return reply({error:'IDENTITY_DENIED'},403);}
 try{
  if(Deno.env.get('SUPABASE_URL')!==DESTINATION)throw new Error('WRONG_DESTINATION');
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'INVALID_REQUEST'},400);
  const reader=req.body?.getReader();if(!reader)return reply({error:'INVALID_REQUEST'},400);
  const chunks=[];let length=0;
  while(true){const next=await reader.read();if(next.done)break;length+=next.value.byteLength;
   if(length>32768){await reader.cancel();return reply({error:'REQUEST_TOO_LARGE'},413);}chunks.push(next.value);}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const input=request(JSON.parse(new TextDecoder().decode(bytes)),actor);
  const keys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')??'{}'),key=keys.default??Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!key)throw new Error('SERVER_CREDENTIAL_UNAVAILABLE');
  const admin=createClient(DESTINATION,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await admin.rpc('glohaus_recovery_control',{operation:input.action,request:input});
  if(error)return reply({error:'OPERATION_REFUSED'},409);
  if(!['upload','download'].includes(input.action))return reply(data);
  const existing=await admin.storage.getBucket(BUCKET);
  if(existing.error){const created=await admin.storage.createBucket(BUCKET,{public:false,fileSizeLimit:PART_BYTES,allowedMimeTypes:['application/octet-stream']});
   if(created.error)throw new Error('BUCKET_UNAVAILABLE');
  }else if(existing.data.public||existing.data.file_size_limit!==PART_BYTES||
   JSON.stringify(existing.data.allowed_mime_types)!==JSON.stringify(['application/octet-stream']))throw new Error('UNSAFE_BUCKET_CONFIGURATION');
  const store=admin.storage.from(BUCKET);
  if(input.action==='upload'){const result=await store.createSignedUploadUrl(input.path,{upsert:false});
   if(result.error)throw new Error('UPLOAD_AUTHORIZATION_FAILED');return reply({url:result.data.signedUrl,path:input.path});}
  const result=await store.createSignedUrl(input.path,60);if(result.error)throw new Error('DOWNLOAD_AUTHORIZATION_FAILED');
  return reply({url:result.data.signedUrl,path:input.path});
 }catch{return reply({error:'REQUEST_REFUSED'},400);}
});
