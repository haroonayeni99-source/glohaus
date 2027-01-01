import {test} from 'node:test';import assert from 'node:assert/strict';
import {assertSequenceWindow,sequenceHighWaterSql} from './sequence-window.mjs';
const sequence=(last_value='7',extra={})=>({schema:'public',name:'counter',owner:'postgres',acl:null,seqstart:'1',seqincrement:'1',seqmax:'9223372036854775807',seqmin:'1',seqcache:'1',seqcycle:false,last_value,is_called:true,...extra});
test('accepts bounded forward sequence movement and retains 64-bit precision',()=>{
 assertSequenceWindow([sequence()],[sequence('8')],[sequence('9')]);
 assertSequenceWindow([sequence('9007199254740993')],[sequence('9007199254740994')],[sequence('9007199254740995')]);
 assert.match(sequenceHighWaterSql([sequence('9007199254740995')]),/,9007199254740995,true/);
 assertSequenceWindow([sequence('1',{is_called:false})],[sequence('1')],[sequence('1')]);
});
test('rejects resets, out-of-window captures, definition changes and unsupported sequences',()=>{
 for(const [middle,last,error] of [[sequence(),sequence('6'),'REGRESSED'],[sequence('10'),sequence('9'),'OUTSIDE_WINDOW'],[sequence('6'),sequence('9'),'OUTSIDE_WINDOW'],[sequence('8',{owner:'other'}),sequence('9'),'DEFINITION_CHANGED'],[sequence('8'),sequence('9',{is_called:false}),'REGRESSED']])
  assert.throws(()=>assertSequenceWindow([sequence()],[middle],[last]),new RegExp(error));
 for(const extra of [{seqcycle:true},{seqincrement:'-1'},{last_value:'1);select 1--'},{is_called:'false'}])
  assert.throws(()=>sequenceHighWaterSql([sequence('7',extra)]),/UNSUPPORTED/);
 assert.throws(()=>assertSequenceWindow([sequence()],[],[]),/DEFINITION_CHANGED/);
});
test('preserves increments, initial not-called state and quotes identifiers/literals',()=>{
 assert.throws(()=>assertSequenceWindow([sequence('7',{seqincrement:'2'})],[sequence('8',{seqincrement:'2'})],[sequence('9',{seqincrement:'2'})]),/OUTSIDE_WINDOW/);
 assert.match(sequenceHighWaterSql([sequence('1',{is_called:false,schema:"a'b",name:'x"y'})]),/^select pg_catalog.setval\('"a''b"\."x""y"'::regclass,1,false\);$/);
});
