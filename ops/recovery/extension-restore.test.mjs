import {test} from 'node:test';import assert from 'node:assert/strict';
import {extensionSetupSql,preparedExtensionToc} from './extension-restore.mjs';
const extensions=[{extname:'plpgsql',extversion:'1.0',schema:'pg_catalog',owner:'bootstrap',schema_owner:'bootstrap'},{extname:'pgcrypto',extversion:'1.3',schema:'extensions',owner:'original',schema_owner:'original'}];
const roles=[{rolname:'bootstrap',rolsuper:true},{rolname:'original',rolsuper:false}];
test('restores original extension creators and reverts isolated temporary privilege in one transaction',()=>{
 const sql=extensionSetupSql(extensions,roles);assert.match(sql,/^BEGIN;/);assert.match(sql,/ALTER ROLE "original" SUPERUSER/);assert.match(sql,/SET SESSION AUTHORIZATION "original"/);assert.match(sql,/ALTER ROLE "original" NOSUPERUSER;\nCOMMIT;$/);
 assert.throws(()=>extensionSetupSql([{...extensions[0],extname:'unknown'}],roles),/UNSUPPORTED/);
 assert.throws(()=>extensionSetupSql([{...extensions[0],owner:'absent'}],roles),/UNSUPPORTED/);
});
test('omits only prepared extension creation and namespace entries, retaining data, ACL and comments',()=>{
 const toc='1; 3079 1 EXTENSION - pgcrypto \n2; 2615 2 SCHEMA - extensions original\n3; 0 3 TABLE DATA vault secrets original\n4; 0 0 ACL extensions some_table original\n5; 0 0 COMMENT - EXTENSION pgcrypto original';
 const result=preparedExtensionToc(toc,extensions);assert.doesNotMatch(result,/^1;|^2;/m);assert.match(result,/TABLE DATA vault secrets/);assert.match(result,/ACL extensions/);assert.match(result,/COMMENT - EXTENSION/);
 assert.throws(()=>preparedExtensionToc('1; 3079 1 EXTENSION - unknown ',extensions),/ARCHIVE_MISMATCH/);
});
