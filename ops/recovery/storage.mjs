import {createHash} from 'node:crypto';
import {privateStorageUrl,recoveryCall} from './client.mjs';
import {PART_BYTES} from '../../supabase/functions/glohaus-recovery/policy.mjs';

export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
// Only encrypted, size-bounded objects. The broker determines bucket and job path.
// Signed URLs and provider error bodies must never be logged.
export function archiveStorage({call=recoveryCall,transport=fetch}={}){
 return async function transfer(bytes,part=0){
  if(!Buffer.isBuffer(bytes)||bytes.length<16||bytes.length>PART_BYTES||
   (bytes[0]&0x80)===0||!Number.isSafeInteger(part)||part<0||part>=10)
   throw new Error('INVALID_ENCRYPTED_PART');
  let stage='UPLOAD';
  try{
   const upload=await call({action:'upload',part});
   const destination=privateStorageUrl(upload.url);
   const sent=await transport(destination,{method:'PUT',redirect:'error',
    headers:{'Content-Type':'application/octet-stream','x-upsert':'false'},body:bytes,
    signal:AbortSignal.timeout(90000)});
   if(!sent.ok)throw new Error('FAILED');
   stage='DOWNLOAD';
   const download=await call({action:'download',part});
   const received=await transport(privateStorageUrl(download.url),{redirect:'error',signal:AbortSignal.timeout(90000)});
   if(!received.ok||!received.body)throw new Error('FAILED');
   const chunks=[];let size=0;
   for await(const chunk of received.body){size+=chunk.length;if(size>PART_BYTES)throw new Error('TOO_LARGE');chunks.push(chunk);}
   const restored=Buffer.concat(chunks);
   if(restored.length!==bytes.length||digest(restored)!==digest(bytes))throw new Error('MISMATCH');
   return restored;
  }catch{throw new Error('ENCRYPTED_'+stage+'_VERIFICATION_FAILED');}
 };
}
