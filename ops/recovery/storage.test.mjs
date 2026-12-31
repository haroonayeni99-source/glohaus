import {test} from 'node:test';import assert from 'node:assert/strict';
import {archiveStorage} from './storage.mjs';
const encrypted=Buffer.concat([Buffer.from([0x85]),Buffer.alloc(32,1)]);
const url='https://rqsyakggwmpkqzzogvll.supabase.co/storage/v1/object/upload/sign/fixed';
test('encrypted transfer preserves bytes and rejects changed downloads',async()=>{
 const operations=[];
 const call=async body=>{operations.push(body);return {url};};
 const transport=async(_url,options)=>options.method==='PUT'?new Response('{}'):new Response(encrypted);
 assert.deepEqual(await archiveStorage({call,transport})(encrypted,2),encrypted);
 assert.deepEqual(operations,[{action:'upload',part:2},{action:'download',part:2}]);
 await assert.rejects(archiveStorage({call,transport:async()=>new Response(Buffer.alloc(encrypted.length))})(encrypted),/DOWNLOAD_VERIFICATION_FAILED/);
});
test('transfer rejects plaintext, excess size and foreign signed destinations',async()=>{
 const call=async()=>({url:'https://attacker.example/storage/v1/object'});
 let sent=false;const transfer=archiveStorage({call,transport:async()=>{sent=true;throw new Error('private text');}});
 for(const bytes of [Buffer.from('plaintext must stay private'),Buffer.alloc(26214401)])await assert.rejects(transfer(bytes),/INVALID_ENCRYPTED_PART/);
 await assert.rejects(transfer(encrypted),/UPLOAD_VERIFICATION_FAILED/);assert.equal(sent,false);
});
test('signed transport forbids redirects and masks provider errors',async()=>{
 const call=async()=>({url});
 const transfer=archiveStorage({call,transport:async(_url,options)=>{assert.equal(options.redirect,'error');throw new Error('private signed token');}});
 await assert.rejects(transfer(encrypted),{message:'ENCRYPTED_UPLOAD_VERIFICATION_FAILED'});
});
