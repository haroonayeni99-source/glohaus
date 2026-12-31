import {test} from 'node:test';import assert from 'node:assert/strict';
import {identifier,rowInventorySql,rowInventory} from './snapshot.mjs';
test('inventory identifiers cannot escape SQL quoting',()=>{
 assert.equal(identifier('a";drop table t;--'),'"a"";drop table t;--"');
 assert.match(rowInventorySql('a','b'),/from only "a"\."b" t$/);
 assert.match(rowInventorySql('a','b'),/order by to_jsonb\(t\)::text collate "C"/);
});
test('all enumerated table checksums and counts are preserved without row values',async()=>{
 const queries=[];const result=await rowInventory(async sql=>{queries.push(sql);return queries.length===1?[{schema:'auth',name:'users'},{schema:'beauty',name:'users'}]:[{rows:'2',sha256:'a'.repeat(64)}];});
 assert.equal(queries.length,3);assert.deepEqual(result.map(x=>[x.schema,x.name,x.rows]),[['auth','users','2'],['beauty','users','2']]);
});
