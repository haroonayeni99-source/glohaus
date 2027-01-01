import {test} from 'node:test';import assert from 'node:assert/strict';import {commandFailure} from './command-failure.mjs';
test('private command failures expose fixed categories only',()=>{
 for(const [stderr,expected] of [['permission denied for table private_name','PERMISSION'],['invalid snapshot identifier private_snapshot','SNAPSHOT'],['canceling statement due to statement timeout','TIMEOUT'],['SSL error: certificate invalid','TLS'],['password authentication failed for private_user','CREDENTIAL'],['server version: 18; pg_dump version: 17','VERSION'],['private arbitrary record value','UNCLASSIFIED']])assert.equal(commandFailure({stderr:Buffer.from(stderr)}),expected);
 assert.equal(commandFailure({error:{code:'ENOBUFS'}}),'OUTPUT_LIMIT');
});
