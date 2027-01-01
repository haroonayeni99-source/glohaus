import {test} from 'node:test';import assert from 'node:assert/strict';import {commandFailure} from './command-failure.mjs';
test('private command failures expose fixed categories only',()=>{
 for(const [stderr,expected] of [['permission denied for table private_name','PERMISSION'],['invalid snapshot identifier private_snapshot','SNAPSHOT'],['canceling statement due to statement timeout','TIMEOUT'],['SSL error: certificate invalid','TLS'],['password authentication failed for private_user','CREDENTIAL'],['server version: 18; pg_dump version: 17','VERSION'],['private arbitrary record value','UNCLASSIFIED']])assert.equal(commandFailure({stderr:Buffer.from(stderr)}),expected);
 assert.equal(commandFailure({error:{code:'ENOBUFS'}}),'OUTPUT_LIMIT');
});
test('restore diagnostics classify private object failures without returning SQL or identifiers',()=>{
 for(const [stderr,expected] of [['ERROR: role "private-role" already exists','OBJECT_EXISTS'],['ERROR: extension "private-extension" is not available','EXTENSION'],['ERROR: unrecognized configuration parameter "private-setting"','CONFIGURATION'],['ERROR: duplicate key value violates unique constraint "private-constraint"','CONSTRAINT']])
  assert.equal(commandFailure({stderr:Buffer.from(stderr)}),expected);
});
